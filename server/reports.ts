import type { User } from "@prisma/client";
import ExcelJS from "exceljs";
import type { Express, Response } from "express";
import { z } from "zod";
import { releaseStatus } from "../src/release.ts";
import { allow, findProject, projectScope } from "./auth.ts";
import { db } from "./db.ts";
import { openBugs, summary, withMembers } from "./summary.ts";

const today = () => new Date().toLocaleDateString("en-CA");
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA");
const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const done = (status: string) => status === "APPROVED" || status === "NA";

const include = {
  members: withMembers,
  items: { orderBy: { position: "asc" } },
  testCases: { orderBy: { code: "asc" } },
  bugs: { orderBy: { code: "asc" } },
} as const;

const loadProjects = (where: object = {}) => db.project.findMany({ where, include, orderBy: { name: "asc" } });

type Loaded = Awaited<ReturnType<typeof loadProjects>>[number];

function projectReport(project: Loaded) {
  const base = summary(project);
  const names = new Map(project.members.map((m) => [m.userId, m.user.name]));
  const open = openBugs(project.bugs);
  return {
    ...base,
    status: releaseStatus(base.readiness, base.critical, base.major),
    generated: today(),
    items: project.items.map((i) => ({
      stage: i.stage,
      title: i.title,
      status: i.status,
      pic: names.get(i.picId ?? "") ?? "",
      evidenceUrl: i.evidenceUrl,
    })),
    tests: (["DETAIL", "SIT", "UAT"] as const).map((type) => {
      const cases = project.testCases.filter((c) => c.type === type);
      const count = (status: string) => cases.filter((c) => c.status === status).length;
      return {
        type,
        total: cases.length,
        pass: count("PASS"),
        fail: count("FAIL"),
        blocked: count("BLOCKED"),
        notRun: count("NOT_RUN"),
      };
    }),
    failed: project.testCases
      .filter((c) => c.status === "FAIL" || c.status === "BLOCKED")
      .map(({ code, type, scenario, status, actual }) => ({ code, type, scenario, status, actual })),
    bugs: open.map(({ code, title, severity, status, assignee }) => ({ code, title, severity, status, assignee })),
    closedBugs: project.bugs.length - open.length,
  };
}

async function teamReport() {
  const [projects, users] = await Promise.all([loadProjects(), db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } })]);
  const rows = projects.map(projectReport);
  const people = users.map((user) => {
    const mine = projects.filter((p) => p.members.some((m) => m.userId === user.id));
    const items = mine.flatMap((p) => p.items).filter((i) => i.picId === user.id && !done(i.status));
    const ready = rows.filter((r) => r.members.some((m) => m.id === user.id));
    return {
      id: user.id,
      name: user.name,
      role: user.role,
      officerId: user.officerId,
      projectList: rows
        .filter((r) => r.members.some((m) => m.id === user.id))
        .map(({ id, name, readiness, status }) => ({ id, name, readiness, status })),
      tasks: mine.flatMap((p) =>
        p.items
          .filter((i) => i.picId === user.id && !done(i.status))
          .map((i) => ({ id: i.id, title: i.title, status: i.status, projectId: p.id, projectName: p.name, dueDate: day(i.dueDate) })),
      ),
      projects: mine.length,
      primary: mine.filter((p) => p.members.some((m) => m.userId === user.id && m.isPrimary)).length,
      readiness: ready.length ? Math.floor(ready.reduce((sum, r) => sum + r.readiness, 0) / ready.length) : null,
      openItems: items.length,
      overdue: items.filter((i) => i.dueDate && day(i.dueDate)! < today()).length,
    };
  });
  return { projects: rows, people };
}

function addSheet(workbook: ExcelJS.Workbook, name: string, header: string[], rows: (string | number | null)[][]) {
  const sheet = workbook.addWorksheet(name);
  sheet.addRows([header, ...rows]);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column) => (column.width = 24));
  sheet.eachRow((row) => (row.alignment = { vertical: "top", wrapText: true }));
}

async function sendWorkbook(res: Response, workbook: ExcelJS.Workbook, fileName: string) {
  res.attachment(fileName);
  res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
}

// computed on read, so no scheduler is needed
async function reminders(user: User) {
  const items = await db.checklistItem.findMany({
    where: {
      picId: user.id,
      status: { notIn: ["APPROVED", "NA"] },
      dueDate: { lte: new Date(inDays(2)) },
      project: projectScope(user),
    },
    include: { project: true },
    orderBy: { dueDate: "asc" },
  });
  const projects = await loadProjects({ ...projectScope(user), targetDate: { lte: new Date(inDays(7)) } });

  return [
    ...items.map((i) => ({
      link: `/projects/${i.projectId}`,
      message: `${i.project.name}: ${i.title} ${day(i.dueDate)! < today() ? "lewat tenggat" : "mendekati tenggat"} (${day(i.dueDate)})`,
    })),
    ...projects
      .map(projectReport)
      .filter((p) => p.status !== "Siap rilis")
      .map((p) => ({ link: `/projects/${p.id}`, message: `${p.name}: target rilis ${p.targetDate}, status ${p.status}` })),
  ];
}

export function reportRoutes(app: Express) {
  app.get("/api/dashboard", allow(), async (_req, res) => {
    const project = projectScope(res.locals.user);
    const [tested, logs] = await Promise.all([
      db.testCase.findMany({
        where: { project, testedAt: { gte: new Date(Date.now() - 8 * 86_400_000) } },
        select: { status: true, testedAt: true },
      }),
      db.activityLog.findMany({
        where: { project, createdAt: { gte: new Date(Date.now() - 15 * 86_400_000) } },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 2000,
      }),
    ]);
    res.json({ tested, activity: logs.map((l) => l.createdAt) });
  });

  app.get("/api/activity", allow(), async (req, res) => {
    const rawMonth = typeof req.query.month === "string" ? req.query.month : "";
    const now = new Date();
    const fallbackMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : fallbackMonth;
    const [year, monthNum] = month.split("-").map(Number);

    // ±1 day UTC buffer so local-timezone dates at month boundaries are never clipped
    const start = new Date(Date.UTC(year, monthNum - 1, 1) - 86_400_000);
    const end = new Date(Date.UTC(year, monthNum, 1) + 86_400_000);

    const project = projectScope(res.locals.user);
    const logs = await db.activityLog.findMany({
      where: { project, createdAt: { gte: start, lt: end } },
      select: {
        id: true,
        projectId: true,
        actorName: true,
        action: true,
        createdAt: true,
        project: { select: { name: true, code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 2500,
    });

    res.json({
      month,
      items: logs.map((l) => ({
        id: l.id,
        projectId: l.projectId,
        projectName: l.project.name,
        projectCode: l.project.code,
        actorName: l.actorName,
        action: l.action,
        createdAt: l.createdAt,
      })),
    });
  });

  app.get("/api/notifications", allow(), async (_req, res) => {
    const user: User = res.locals.user;
    const [items, unread] = await Promise.all([
      db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);
    res.json({ unread, items, reminders: await reminders(user) });
  });

  app.post("/api/notifications/read", allow(), async (req, res) => {
    const { id } = z.object({ id: z.string().optional() }).parse(req.body ?? {});
    await db.notification.updateMany({
      where: { userId: res.locals.user.id, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  });

  app.get("/api/profile", allow(), async (_req, res) => {
    const user: User = res.locals.user;
    const { people, projects } = await teamReport();
    const me = people.find((p) => p.id === user.id)!;
    const team = people.filter((p) => p.officerId === user.id);
    const visible = await db.project.findMany({ where: projectScope(user), select: { id: true } });
    const ids = new Set(visible.map((p) => p.id));
    const review = projects.filter((p) => ids.has(p.id)).flatMap((p) => p.items).filter((i) => i.status === "REVIEW").length;
    const stats = {
      LEAD: [
        ["Proyek", projects.length],
        ["Anggota tim", people.length - 1],
        ["Siap rilis", projects.filter((p) => p.status === "Siap rilis").length],
        ["Menunggu review", review],
      ],
      OFFICER: [
        ["Proyek saya", me.projects],
        ["Anggota tim", team.length],
        ["Menunggu review", review],
        ["Tugas terbuka", me.openItems],
      ],
      ASSOCIATE: [
        ["Proyek saya", me.projects],
        ["Tugas terbuka", me.openItems],
        ["Lewat tenggat", me.overdue],
        ["Rata-rata kesiapan", me.readiness === null ? "-" : `${me.readiness}%`],
      ],
    }[user.role];
    res.json({
      stats: stats.map(([label, value]) => ({ label, value })),
      officer: people.find((p) => p.id === user.officerId)?.name ?? null,
      team: team.map((p) => ({ id: p.id, name: p.name })),
      projects: me.projectList,
    });
  });

  app.get("/api/team", allow("LEAD", "OFFICER"), async (_req, res) => {
    const user: User = res.locals.user;
    const { people } = await teamReport();
    res.json(user.role === "LEAD" ? people : people.filter((p) => p.officerId === user.id));
  });

  app.get("/api/reports", allow("LEAD"), async (_req, res) => {
    res.json(await teamReport());
  });

  app.get("/api/reports/export", allow("LEAD"), async (_req, res) => {
    const { projects, people } = await teamReport();
    const workbook = new ExcelJS.Workbook();
    addSheet(
      workbook,
      "Proyek",
      ["Proyek", "Kode", "PIC", "Status rilis", "Kesiapan %", "Pass rate %", "Bug terbuka", "Critical", "Major", "Target rilis"],
      projects.map((p) => [
        p.name,
        p.code,
        p.members.find((m) => m.isPrimary)?.name ?? "",
        p.status,
        p.readiness,
        p.passRate,
        p.openBugs,
        p.critical,
        p.major,
        p.targetDate,
      ]),
    );
    addSheet(
      workbook,
      "QA",
      ["Nama", "Role", "Proyek", "Sebagai PIC", "Rata-rata kesiapan %", "Item terbuka", "Lewat tenggat"],
      people.map((p) => [p.name, p.role, p.projects, p.primary, p.readiness, p.openItems, p.overdue]),
    );
    await sendWorkbook(res, workbook, `laporan-qa-${today()}.xlsx`);
  });

  const oneProject = async (user: User, id: string) => {
    const { id: projectId } = await findProject(user, id);
    const [project] = await loadProjects({ id: projectId });
    return projectReport(project);
  };

  app.get("/api/projects/:id/report", allow(), async (req, res) => {
    res.json(await oneProject(res.locals.user, String(req.params.id)));
  });

  app.get("/api/projects/:id/report/export", allow(), async (req, res) => {
    const report = await oneProject(res.locals.user, String(req.params.id));
    const workbook = new ExcelJS.Workbook();
    addSheet(workbook, "Ringkasan", ["Keterangan", "Nilai"], [
      ["Proyek", report.name],
      ["Tanggal laporan", report.generated],
      ["Target rilis", report.targetDate],
      ["Status rilis", report.status],
      ["Kesiapan %", report.readiness],
      ["Pass rate %", report.passRate],
      ["Bug terbuka", report.openBugs],
      ["Bug closed", report.closedBugs],
      ["QA", report.members.map((m) => m.name).join(", ")],
    ]);
    addSheet(
      workbook,
      "Checklist",
      ["Tahap", "Item", "Status", "PIC", "Bukti"],
      report.items.map((i) => [i.stage, i.title, i.status, i.pic, i.evidenceUrl]),
    );
    addSheet(
      workbook,
      "Test case",
      ["Tipe", "Total", "Pass", "Fail", "Blocked", "Belum"],
      report.tests.map((t) => [t.type, t.total, t.pass, t.fail, t.blocked, t.notRun]),
    );
    addSheet(
      workbook,
      "Fail dan Blocked",
      ["ID", "Tipe", "Skenario", "Status", "Hasil aktual"],
      report.failed.map((c) => [c.code, c.type, c.scenario, c.status, c.actual]),
    );
    addSheet(
      workbook,
      "Bug terbuka",
      ["ID", "Judul", "Severity", "Status", "Assignee"],
      report.bugs.map((b) => [b.code, b.title, b.severity, b.status, b.assignee]),
    );
    await sendWorkbook(res, workbook, `${report.code}-summary-${report.generated}.xlsx`);
  });
}
