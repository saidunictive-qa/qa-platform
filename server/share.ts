import { randomBytes } from "node:crypto";
import type { User } from "@prisma/client";
import type { Express, Request } from "express";
import { z } from "zod";
import { uploadDir } from "./assets.ts";
import { allow, findProject, guardAttempts, hashPassword, projectScope, sha256, verifyPassword } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { audience, notify } from "./notify.ts";
import { caseFields, caseType, updateCase } from "./testcases.ts";

// token and password travel in headers so they stay out of access logs
async function openLink(req: Request) {
  const token = req.get("x-share-token") ?? "";
  const link = await db.shareLink.findUnique({ where: { tokenHash: sha256(token) }, include: { project: true } });
  if (!link || link.revokedAt || link.expiresAt < new Date())
    throw new HttpError(404, "Link tidak berlaku atau sudah dicabut");

  if (link.passwordHash) {
    const given = req.get("x-share-password");
    if (!given) throw new HttpError(401, "Link ini butuh password");
    const password = decodeURIComponent(given);
    await guardAttempts(`${req.ip}:${link.id}`, () => verifyPassword(password, link.passwordHash!), "Password salah");
  }
  return link;
}

async function ownBug(user: User, id: string) {
  const bug = await db.bug.findFirst({ where: { id, project: projectScope(user) }, include: { files: true } });
  if (!bug) throw new HttpError(404, "Bug tidak ditemukan");
  return bug;
}

async function sharedBug(req: Request) {
  const share = await db.bugShare.findUnique({
    where: { tokenHash: sha256(req.get("x-share-token") ?? "") },
    include: { bug: { include: { files: true, project: true } } },
  });
  if (!share || share.expiresAt < new Date()) throw new HttpError(404, "Link tidak berlaku atau sudah dicabut");
  return share.bug;
}

function bugShareRoutes(app: Express) {
  app.get("/api/bugs/:id", allow(), async (req, res) => {
    const { files, ...bug } = await ownBug(res.locals.user, String(req.params.id));
    res.json({ ...bug, files: files.map(({ storedName, ...f }) => f) });
  });

  app.post("/api/bugs/:id/share", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const bug = await ownBug(user, String(req.params.id));
    const token = randomBytes(32).toString("base64url");
    await db.bugShare.create({
      data: { bugId: bug.id, tokenHash: sha256(token), createdBy: user.name, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });
    await db.activityLog.create({ data: { projectId: bug.projectId, actorName: user.name, action: `${bug.code}: link untuk developer dibuat` } });
    res.json({ token });
  });

  app.delete("/api/bugs/:id/share", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const bug = await ownBug(user, String(req.params.id));
    await db.bugShare.deleteMany({ where: { bugId: bug.id } });
    await db.activityLog.create({ data: { projectId: bug.projectId, actorName: user.name, action: `${bug.code}: link developer dicabut` } });
    res.json({ ok: true });
  });

  app.get("/api/share/bug", async (req, res) => {
    const { code, title, severity, status, reporter, environment, steps, expected, actual, files, project } = await sharedBug(req);
    res.json({
      project: project.name,
      ...{ code, title, severity, status, reporter, environment, steps, expected, actual },
      files: files.filter((f) => f.storedName).map(({ id, fileName }) => ({ id, fileName })),
    });
  });

  app.get("/api/share/bug/files/:id", async (req, res) => {
    const file = (await sharedBug(req)).files.find((f) => f.id === req.params.id);
    if (!file?.storedName) throw new HttpError(404, "File tidak ditemukan");
    res.set("X-Content-Type-Options", "nosniff");
    res.download(file.storedName, file.fileName, { root: uploadDir() });
  });
}

export function shareRoutes(app: Express) {
  bugShareRoutes(app);
  app.get("/api/projects/:id/shares", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const links = await db.shareLink.findMany({
      where: { projectId: project.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    res.json(links.map(({ tokenHash, passwordHash, ...link }) => ({ ...link, hasPassword: !!passwordHash })));
  });

  app.post("/api/projects/:id/shares", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const project = await findProject(user, String(req.params.id));
    const data = z
      .object({
        type: caseType,
        canEdit: z.boolean(),
        days: z.number().int().min(1).max(90),
        password: z.string().min(6, "Password link minimal 6 karakter").max(100).optional(),
      })
      .parse(req.body);

    const token = randomBytes(32).toString("base64url");
    await db.shareLink.create({
      data: {
        projectId: project.id,
        type: data.type,
        canEdit: data.canEdit,
        tokenHash: sha256(token),
        passwordHash: data.password ? await hashPassword(data.password) : null,
        expiresAt: new Date(Date.now() + data.days * 24 * 60 * 60 * 1000),
        createdBy: user.name,
      },
    });
    const mode = data.canEdit ? "edit" : "lihat";
    await db.activityLog.create({
      data: { projectId: project.id, actorName: user.name, action: `Link ${data.type} (${mode}) dibuat` },
    });
    res.json({ token });
  });

  app.delete("/api/shares/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const link = await db.shareLink.findFirst({ where: { id: String(req.params.id), project: projectScope(user) } });
    if (!link) throw new HttpError(404, "Link tidak ditemukan");
    await db.shareLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
    await db.activityLog.create({
      data: { projectId: link.projectId, actorName: user.name, action: `Link ${link.type} dicabut` },
    });
    res.json({ ok: true });
  });

  app.get("/api/share", async (req, res) => {
    const link = await openLink(req);
    const cases = await db.testCase.findMany({
      where: { projectId: link.projectId, type: link.type },
      orderBy: { code: "asc" },
    });
    res.json({
      project: link.project.name,
      type: link.type,
      canEdit: link.canEdit,
      cases: cases.map(({ projectId, testedBy, testedAt, ...c }) => c),
    });
  });

  app.patch("/api/share/cases/:id", async (req, res) => {
    const link = await openLink(req);
    if (!link.canEdit) throw new HttpError(403, "Link ini hanya untuk melihat");
    const { guestName, version, ...changes } = caseFields
      .pick({ actual: true, status: true, notes: true })
      .partial()
      .extend({ guestName: z.string().trim().min(1, "Isi namamu dulu").max(60), version: z.number().int() })
      .strict("Kolom ini tidak bisa diubah lewat link")
      .parse(req.body);

    const item = await db.testCase.findFirst({
      where: { id: String(req.params.id), projectId: link.projectId, type: link.type },
    });
    if (!item) throw new HttpError(404, "Test case tidak ditemukan");
    const saved = await updateCase(item, version, changes, `${guestName} (tamu)`);
    if (changes.status === "FAIL" && item.status !== "FAIL") {
      const users = await audience(link.projectId, { members: true, leads: true, officers: true });
      await notify(users, link.projectId, `${guestName} (tamu) menandai ${item.code} ${item.type} Fail`);
    }
    res.json({ version: saved });
  });
}
