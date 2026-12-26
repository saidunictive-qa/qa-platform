import type { BugStatus, User } from "@prisma/client";
import type { Express } from "express";
import { z } from "zod";
import { allow, findProject, projectScope } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { audience, notify } from "./notify.ts";
import { httpUrl } from "./validate.ts";

const long = z.string().max(5000, "Teks maksimal 5000 karakter");

const fields = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(300),
  module: z.string().trim().max(100),
  environment: z.string().trim().max(200),
  steps: long,
  expected: long,
  actual: long,
  severity: z.enum(["CRITICAL", "MAJOR", "MINOR", "TRIVIAL"]),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  status: z.enum(["OPEN", "IN_PROGRESS", "READY_FOR_TEST", "CLOSED", "REOPEN"]),
  assignee: z.string().trim().max(100),
  evidenceUrl: httpUrl,
});

const statusText: Record<BugStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  READY_FOR_TEST: "Ready for Test",
  CLOSED: "Closed",
  REOPEN: "Reopen",
};

export function bugRoutes(app: Express) {
  app.get("/api/projects/:id/bugs", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    res.json(
      await db.bug.findMany({
        where: { projectId: project.id },
        include: { testCase: { select: { code: true, type: true } }, files: true },
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  app.post("/api/projects/:id/bugs", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const project = await findProject(user, String(req.params.id));
    const data = fields.partial().required({ title: true }).extend({ testCaseId: z.string().optional() }).parse(req.body);
    if (data.testCaseId && !(await db.testCase.findFirst({ where: { id: data.testCaseId, projectId: project.id } })))
      throw new HttpError(400, "Test case bukan milik proyek ini");

    const codes = await db.bug.findMany({ where: { projectId: project.id }, select: { code: true } });
    const next = Math.max(0, ...codes.map((b) => Number(b.code.split("-").pop()) || 0)) + 1;
    const code = `${project.code}-BUG-${String(next).padStart(3, "0")}`;

    const bug = await db.bug.create({ data: { ...data, code, projectId: project.id, reporter: user.name } });
    await db.activityLog.create({ data: { projectId: project.id, actorName: user.name, action: `${code}: bug dibuat` } });
    const users = await audience(project.id, { members: true, leads: true, officers: true });
    const link = `/projects/${project.id}?tab=bugs&bug=${bug.id}`;
    await notify(users, project.id, `Bug ${bug.severity.toLowerCase()} baru ${code}: ${bug.title}`, user.id, link);
    res.json({ id: bug.id, code });
  });

  app.patch("/api/bugs/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const { version, ...changes } = fields.partial().extend({ version: z.number().int() }).parse(req.body);
    const bug = await db.bug.findFirst({ where: { id: String(req.params.id), project: projectScope(user) } });
    if (!bug) throw new HttpError(404, "Bug tidak ditemukan");

    const { count } = await db.bug.updateMany({
      where: { id: bug.id, version },
      data: { ...changes, version: { increment: 1 } },
    });
    if (!count) throw new HttpError(409, "Bug sudah diubah orang lain, perubahanmu tidak disimpan");

    const detail =
      changes.status && changes.status !== bug.status
        ? `${statusText[bug.status]} → ${statusText[changes.status]}`
        : `diperbarui (${Object.keys(changes).join(", ")})`;
    await db.activityLog.create({
      data: { projectId: bug.projectId, actorName: user.name, action: `${bug.code}: ${detail}` },
    });
    if (changes.status !== bug.status && (changes.status === "READY_FOR_TEST" || changes.status === "REOPEN")) {
      const users = await audience(bug.projectId, { members: true, officers: true, leads: changes.status === "REOPEN" });
      const link = `/projects/${bug.projectId}?tab=bugs&bug=${bug.id}`;
      await notify(users, bug.projectId, `${bug.code} ${statusText[changes.status]}: ${bug.title}`, user.id, link);
    }
    res.json({ version: version + 1 });
  });
}
