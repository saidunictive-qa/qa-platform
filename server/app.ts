import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Prisma, type User } from "@prisma/client";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { z } from "zod";
import {
  allow,
  assertUnlocked,
  currentUser,
  endSession,
  guardAttempts,
  hashPassword,
  isLocked,
  projectScope,
  sha256,
  startSession,
  verifyPassword,
} from "./auth.ts";
import { assetRoutes } from "./assets.ts";
import { bugRoutes } from "./bugs.ts";
import { checklist } from "./checklist.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { extensionRoutes } from "./extension.ts";
import { forumRoutes } from "./forum.ts";
import { audience, notify } from "./notify.ts";
import { photoRoutes } from "./photos.ts";
import { reportRoutes } from "./reports.ts";
import { shareRoutes } from "./share.ts";
import { summary, withMembers } from "./summary.ts";
import { testCaseRoutes } from "./testcases.ts";
import { httpUrl, isoDate as date, toDate } from "./validate.ts";

const publicUser = ({ id, name, email, role, active, officerId, photo, phone }: User) => ({
  id,
  name,
  email,
  role,
  active,
  officerId,
  photo,
  phone,
  locked: isLocked(email),
});

const email = z.string().trim().toLowerCase().email("Email tidak valid");
const password = z.string().min(8, "Password minimal 8 karakter").max(200);
const name = z.string().trim().min(1, "Nama wajib diisi").max(100);
const role = z.enum(["LEAD", "OFFICER", "ASSOCIATE"]);
const phone = z.string().trim().regex(/^(|(0|62)8[0-9]{7,12})$/, "Nomor WhatsApp harus 08... atau 628...");

const projectBody = z.object({
  name,
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "Kode 2-8 huruf atau angka"),
  targetDate: date,
  picId: z.string().min(1, "PIC wajib dipilih"),
  supportIds: z.array(z.string()),
});

async function memberRows(picId: string, supportIds: string[]) {
  const ids = [...new Set([picId, ...supportIds])];
  const found = await db.user.count({ where: { id: { in: ids }, active: true } });
  if (found !== ids.length) throw new HttpError(400, "Anggota tidak ditemukan atau nonaktif");
  return ids.map((userId) => ({ userId, isPrimary: userId === picId }));
}

export function createApp(options: { vite?: RequestHandler } = {}) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/auth/me", async (req, res) => {
    const user = await currentUser(req);
    res.json({ user: user && publicUser(user), needsSetup: (await db.user.count()) === 0 });
  });

  app.post("/api/auth/setup", async (req, res) => {
    const data = z.object({ name, email, password }).parse(req.body);
    const passwordHash = await hashPassword(data.password);
    const user = await db.$transaction(async (tx) => {
      if (await tx.user.count()) throw new HttpError(403, "Setup sudah selesai");
      return tx.user.create({ data: { name: data.name, email: data.email, passwordHash, role: "LEAD" } });
    });
    await startSession(res, user.id);
    res.json(publicUser(user));
  });

  app.post("/api/auth/login", async (req, res) => {
    const data = z.object({ email, password: z.string().max(200) }).parse(req.body);
    const user = await db.user.findUnique({ where: { email: data.email } });
    await guardAttempts(
      `${req.ip}:${data.email}`,
      async () => !!user?.active && (await verifyPassword(data.password, user.passwordHash)),
      "Email atau password salah",
    );
    await startSession(res, user!.id);
    res.json(publicUser(user!));
  });

  app.post("/api/auth/logout", async (req, res) => {
    await endSession(req, res);
    res.json({ ok: true });
  });

  app.patch("/api/profile", allow(), async (req, res) => {
    const user: User = res.locals.user;
    assertUnlocked(user);
    const data = z.object({ name, phone, currentPassword: z.string().max(200), newPassword: password }).partial().parse(req.body);
    if (data.newPassword)
      await guardAttempts(
        `password:${user.id}`,
        () => verifyPassword(data.currentPassword ?? "", user.passwordHash),
        "Password lama salah",
      );
    const updated = await db.user.update({
      where: { id: user.id },
      data: { name: data.name, phone: data.phone, passwordHash: data.newPassword ? await hashPassword(data.newPassword) : undefined },
    });
    // a new password signs out every other device
    if (data.newPassword)
      await db.session.deleteMany({ where: { userId: user.id, tokenHash: { not: sha256(req.cookies.session) } } });
    res.json(publicUser(updated));
  });

  app.get("/api/users", allow("LEAD"), async (_req, res) => {
    const users = await db.user.findMany({ orderBy: { name: "asc" }, include: { memberships: true } });
    res.json(users.map((u) => ({ ...publicUser(u), projectCount: u.memberships.length })));
  });

  app.post("/api/users", allow("LEAD"), async (req, res) => {
    const data = z.object({ name, email, password, role }).parse(req.body);
    const user = await db.user.create({
      data: { name: data.name, email: data.email, role: data.role, passwordHash: await hashPassword(data.password) },
    });
    res.json(publicUser(user));
  });

  app.patch("/api/users/:id", allow("LEAD"), async (req, res) => {
    const id = String(req.params.id);
    const data = z.object({ role, active: z.boolean(), password, officerId: z.string().nullable() }).partial().parse(req.body);
    if (id === res.locals.user.id && (data.active === false || (data.role && data.role !== "LEAD")))
      throw new HttpError(400, "Tidak bisa menurunkan atau menonaktifkan akun sendiri");
    const current = await db.user.findUniqueOrThrow({ where: { id } });
    // the officer assignment stays editable, it belongs to the team structure
    if (data.role !== undefined || data.active !== undefined || data.password !== undefined) assertUnlocked(current);
    const nextRole = data.role ?? current.role;
    if (data.officerId) {
      if (nextRole !== "ASSOCIATE") throw new HttpError(400, "Hanya QA Associate yang bisa punya Officer");
      const officer = await db.user.findFirst({ where: { id: data.officerId, role: "OFFICER", active: true } });
      if (!officer) throw new HttpError(400, "Officer tidak ditemukan atau nonaktif");
    }
    const user = await db.user.update({
      where: { id },
      data: {
        role: data.role,
        active: data.active,
        officerId: nextRole === "ASSOCIATE" ? data.officerId : null,
        passwordHash: data.password ? await hashPassword(data.password) : undefined,
      },
    });
    // supervision ends when the officer changes role
    if (nextRole !== "OFFICER") await db.user.updateMany({ where: { officerId: id }, data: { officerId: null } });
    if (data.active === false || data.password) await db.session.deleteMany({ where: { userId: id } });
    res.json(publicUser(user));
  });

  app.get("/api/projects", allow(), async (_req, res) => {
    const projects = await db.project.findMany({
      where: projectScope(res.locals.user),
      include: { members: withMembers, items: true, testCases: true, bugs: true },
    });
    res.json(projects.map(summary).sort((a, b) => b.readiness - a.readiness));
  });

  app.post("/api/projects", allow("LEAD"), async (req, res) => {
    const data = projectBody.parse(req.body);
    const project = await db.project.create({
      data: {
        name: data.name,
        code: data.code,
        targetDate: toDate(data.targetDate),
        members: { create: await memberRows(data.picId, data.supportIds) },
        items: { create: checklist() },
        logs: { create: { actorName: res.locals.user.name, action: "Proyek dibuat" } },
      },
    });
    await notify([data.picId, ...data.supportIds], project.id, `Kamu ditugaskan ke proyek ${data.name}`, res.locals.user.id);
    res.json({ id: project.id });
  });

  app.put("/api/projects/:id", allow("LEAD"), async (req, res) => {
    const projectId = String(req.params.id);
    const data = projectBody.parse(req.body);
    const members = await memberRows(data.picId, data.supportIds);
    const before = new Set((await db.projectMember.findMany({ where: { projectId } })).map((m) => m.userId));
    await db.$transaction([
      db.project.update({
        where: { id: projectId },
        data: {
          name: data.name,
          code: data.code,
          targetDate: toDate(data.targetDate),
          members: { deleteMany: {}, create: members },
          logs: { create: { actorName: res.locals.user.name, action: "Data proyek atau anggota diubah" } },
        },
      }),
      db.checklistItem.updateMany({
        where: { projectId, picId: { notIn: members.map((m) => m.userId) } },
        data: { picId: null },
      }),
    ]);
    const added = members.map((m) => m.userId).filter((id) => !before.has(id));
    await notify(added, projectId, `Kamu ditugaskan ke proyek ${data.name}`, res.locals.user.id);
    res.json({ ok: true });
  });

  app.get("/api/projects/:id", allow(), async (req, res) => {
    const project = await db.project.findFirst({
      where: { id: String(req.params.id), ...projectScope(res.locals.user) },
      include: {
        members: withMembers,
        items: { orderBy: { position: "asc" } },
        logs: { orderBy: { createdAt: "desc" }, take: 30 },
        testCases: true,
        bugs: true,
      },
    });
    if (!project) throw new HttpError(404, "Proyek tidak ditemukan");
    res.json({ ...summary(project), items: project.items, logs: project.logs });
  });

  app.get("/api/tasks", allow(), async (_req, res) => {
    const user: User = res.locals.user;
    const mine = { picId: user.id, status: { notIn: ["APPROVED" as const, "NA" as const] } };
    const items = await db.checklistItem.findMany({
      where: {
        project: projectScope(user),
        OR: user.role === "ASSOCIATE" ? [mine] : [mine, { status: "REVIEW" }],
      },
      include: { project: true },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { position: "asc" }],
    });
    const retests = await db.bug.findMany({
      where: { status: "READY_FOR_TEST", project: { members: { some: { userId: user.id } } } },
      include: { project: true },
    });
    res.json([
      ...retests.map((b) => ({
        id: b.id,
        title: `${b.code} ${b.title}`,
        status: "RETEST",
        dueDate: null,
        projectId: b.projectId,
        projectName: b.project.name,
      })),
      ...items.map((i) => ({
        id: i.id,
        title: i.title,
        status: i.status,
        dueDate: i.dueDate?.toISOString().slice(0, 10) ?? null,
        projectId: i.projectId,
        projectName: i.project.name,
      })),
    ]);
  });

  app.patch("/api/items/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const data = z
      .object({
        version: z.number().int(),
        status: z.enum(["NOT_STARTED", "IN_PROGRESS", "REVIEW", "APPROVED", "NA"]).optional(),
        picId: z.string().nullable().optional(),
        dueDate: date.optional(),
        evidenceUrl: httpUrl.optional(),
        naReason: z.string().trim().max(500).optional(),
      })
      .parse(req.body);

    const item = await db.checklistItem.findFirst({
      where: { id: String(req.params.id), project: projectScope(user) },
      include: { project: { include: { members: true } } },
    });
    if (!item) throw new HttpError(404, "Item tidak ditemukan");

    const status = data.status ?? item.status;
    const reviewer = user.role !== "ASSOCIATE";
    const locked = item.status === "APPROVED" || item.status === "NA";
    const closing = status !== item.status && (status === "APPROVED" || status === "NA");

    if (!reviewer && (locked || closing))
      throw new HttpError(403, "Hanya Lead atau Officer yang bisa menyetujui atau membuka item ini");
    if (user.role === "OFFICER" && closing && status === "APPROVED" && item.submittedById === user.id)
      throw new HttpError(403, "Pekerjaan sendiri harus disetujui orang lain");
    if (status === "NA" && !(data.naReason ?? item.naReason))
      throw new HttpError(400, "Alasan wajib diisi untuk Tidak perlu");
    if (data.picId && !item.project.members.some((m) => m.userId === data.picId))
      throw new HttpError(400, "PIC harus anggota proyek");

    const { version, dueDate, ...changes } = data;
    const { count } = await db.checklistItem.updateMany({
      where: { id: item.id, version },
      data: {
        ...changes,
        dueDate: toDate(dueDate),
        submittedById: status === "REVIEW" && item.status !== "REVIEW" ? user.id : undefined,
        version: { increment: 1 },
      },
    });
    if (!count) throw new HttpError(409, "Item sudah diubah orang lain, muat ulang halaman");

    const action = status !== item.status ? `${item.title}: ${item.status} → ${status}` : `${item.title}: diperbarui`;
    await db.activityLog.create({ data: { projectId: item.projectId, actorName: user.name, action } });

    const about = `${item.project.name}: ${item.title}`;
    if (data.picId && data.picId !== item.picId)
      await notify([data.picId], item.projectId, `Kamu jadi PIC ${about}`, user.id);
    if (status !== item.status) {
      if (status === "REVIEW") {
        const reviewers = await audience(item.projectId, { leads: true, officers: true });
        await notify(reviewers, item.projectId, `${about} menunggu review`, user.id);
      } else if (status === "APPROVED") {
        await notify([item.picId, item.submittedById], item.projectId, `${about} disetujui`, user.id);
      } else if (item.status === "REVIEW") {
        await notify([item.submittedById], item.projectId, `${about} dikembalikan`, user.id);
      }
    }
    res.json({ version: version + 1 });
  });

  testCaseRoutes(app);
  photoRoutes(app);
  forumRoutes(app);
  shareRoutes(app);
  bugRoutes(app);
  assetRoutes(app);
  reportRoutes(app);
  extensionRoutes(app);

  // Restrict integration & manual docs strictly to QA Lead accounts
  const leadDocs: Record<string, string> = {
    integration: "docs/INTEGRATION.md",
    manual: "docs/MANUAL_BOOK.md",
  };
  app.get("/api/docs/:name", allow("LEAD"), async (req, res) => {
    const file = leadDocs[String(req.params.name)];
    if (!file) throw new HttpError(404, "Dokumen tidak ditemukan");
    const content = await readFile(resolve(file), "utf8");
    res.set("X-Content-Type-Options", "nosniff");
    res.type("text/markdown; charset=utf-8").send(content);
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Tidak ditemukan" });
  });

  const dist = resolve("dist");
  if (options.vite) {
    app.use(options.vite);
  } else if (existsSync(dist)) {
    app.use(express.static(dist));
    app.use((_req, res) => res.sendFile(resolve(dist, "index.html")));
  }

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0].message });
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return void res.status(409).json({ error: "Email atau kode sudah dipakai" });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")
      return void res.status(404).json({ error: "Data tidak ditemukan" });
    if (error.status === 413) return void res.status(413).json({ error: "File terlalu besar (maksimal Excel 2 MB, dokumen/video 50 MB)" });
    console.error(error);
    res.status(error.status ?? 500).json({ error: "Terjadi kesalahan di server" });
  };
  app.use(onError);

  return app;
}
