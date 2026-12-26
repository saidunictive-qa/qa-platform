import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import type { DocKind, User } from "@prisma/client";
import express, { type Express } from "express";
import { z } from "zod";
import { allow, findProject, projectScope } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { httpUrl, isoDate, toDate } from "./validate.ts";

export const uploadDir = () => resolve(process.env.UPLOAD_DIR ?? "uploads");

// no html or svg, downloads are always attachments
const extensions = [".pdf", ".docx", ".xlsx", ".pptx", ".txt", ".png", ".jpg", ".jpeg", ".mp4", ".webm", ".json"];

const meta = z.object({
  kind: z.enum(["MANUAL_BOOK", "TEST_PLAN", "BA_SIT", "BA_UAT", "RELEASE_NOTE", "OTHER", "EVIDENCE"]),
  title: z.string().trim().min(1, "Judul wajib diisi").max(200),
  bugId: z.string().optional(),
});

async function nextVersion(projectId: string, kind: DocKind, title: string, bugId?: string) {
  const last = await db.document.findFirst({
    where: { projectId, kind, title, bugId: bugId ?? null },
    orderBy: { version: "desc" },
  });
  return (last?.version ?? 0) + 1;
}

async function checkBug(projectId: string, { kind, bugId }: { kind: DocKind; bugId?: string }) {
  if ((kind === "EVIDENCE") !== !!bugId) throw new HttpError(400, "Bukti harus terhubung ke bug");
  if (bugId && !(await db.bug.findFirst({ where: { id: bugId, projectId } })))
    throw new HttpError(400, "Bug bukan milik proyek ini");
}

const log = (projectId: string, actorName: string, action: string) =>
  db.activityLog.create({ data: { projectId, actorName, action } });

const automation = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(100),
  repoUrl: httpUrl.refine(Boolean, "Link repo wajib diisi"),
  branch: z.string().trim().max(100),
  framework: z.string().trim().max(100),
  lastRunAt: isoDate,
  reportUrl: httpUrl,
});

export function assetRoutes(app: Express) {
  app.get("/api/projects/:id/documents", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const documents = await db.document.findMany({
      where: { projectId: project.id, bugId: null },
      orderBy: [{ kind: "asc" }, { title: "asc" }, { version: "desc" }],
    });
    res.json(documents.map(({ storedName, ...d }) => d));
  });

  app.post("/api/projects/:id/documents", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const project = await findProject(user, String(req.params.id));
    const data = meta.extend({ url: httpUrl.refine(Boolean, "Link wajib diisi") }).parse(req.body);
    await checkBug(project.id, data);
    const version = await nextVersion(project.id, data.kind, data.title, data.bugId);
    await db.document.create({ data: { ...data, version, projectId: project.id, uploadedBy: user.name } });
    await log(project.id, user.name, `${data.title} v${version}: link ditambahkan`);
    res.json({ ok: true });
  });

  app.post(
    "/api/projects/:id/documents/upload",
    allow(),
    express.raw({ type: "application/octet-stream", limit: "20mb" }),
    async (req, res) => {
      const user: User = res.locals.user;
      const project = await findProject(user, String(req.params.id));
      const { fileName, ...data } = meta.extend({ fileName: z.string().min(1).max(200) }).parse(req.query);
      const name = basename(fileName);
      const extension = extname(name).toLowerCase();
      if (!extensions.includes(extension)) throw new HttpError(400, `Tipe file harus ${extensions.join(", ")}`);
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, "File kosong");
      await checkBug(project.id, data);

      const storedName = randomUUID() + extension;
      await mkdir(uploadDir(), { recursive: true });
      await writeFile(join(uploadDir(), storedName), req.body);
      const version = await nextVersion(project.id, data.kind, data.title, data.bugId);
      await db.document.create({
        data: {
          ...data,
          version,
          projectId: project.id,
          fileName: name,
          storedName,
          size: req.body.length,
          uploadedBy: user.name,
        },
      });
      await log(project.id, user.name, `${data.title} v${version}: file diunggah`);
      res.json({ ok: true });
    },
  );

  app.get("/api/documents/:id/download", allow(), async (req, res) => {
    const document = await db.document.findFirst({
      where: { id: String(req.params.id), project: projectScope(res.locals.user) },
    });
    if (!document?.storedName) throw new HttpError(404, "File tidak ditemukan");
    res.set("X-Content-Type-Options", "nosniff");
    res.download(document.storedName, document.fileName, { root: uploadDir() });
  });

  app.delete("/api/documents/:id", allow("LEAD", "OFFICER"), async (req, res) => {
    const user: User = res.locals.user;
    const document = await db.document.findFirst({
      where: { id: String(req.params.id), project: projectScope(user) },
    });
    if (!document) throw new HttpError(404, "Dokumen tidak ditemukan");
    await db.document.delete({ where: { id: document.id } });
    if (document.storedName) await rm(join(uploadDir(), document.storedName), { force: true });
    await log(document.projectId, user.name, `${document.title} v${document.version}: dihapus`);
    res.json({ ok: true });
  });

  app.get("/api/projects/:id/automation", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    res.json(await db.automationLink.findMany({ where: { projectId: project.id }, orderBy: { name: "asc" } }));
  });

  app.post("/api/projects/:id/automation", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const project = await findProject(user, String(req.params.id));
    const { lastRunAt, ...data } = automation.partial().required({ name: true, repoUrl: true }).parse(req.body);
    await db.automationLink.create({ data: { ...data, lastRunAt: toDate(lastRunAt), projectId: project.id } });
    await log(project.id, user.name, `Automation ${data.name}: ditambahkan`);
    res.json({ ok: true });
  });

  app.patch("/api/automation/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const { lastRunAt, ...changes } = automation.partial().parse(req.body);
    const link = await db.automationLink.findFirst({
      where: { id: String(req.params.id), project: projectScope(user) },
    });
    if (!link) throw new HttpError(404, "Link tidak ditemukan");
    await db.automationLink.update({ where: { id: link.id }, data: { ...changes, lastRunAt: toDate(lastRunAt) } });
    await log(link.projectId, user.name, `Automation ${link.name}: diperbarui`);
    res.json({ ok: true });
  });

  app.delete("/api/automation/:id", allow("LEAD", "OFFICER"), async (req, res) => {
    const user: User = res.locals.user;
    const link = await db.automationLink.findFirst({
      where: { id: String(req.params.id), project: projectScope(user) },
    });
    if (!link) throw new HttpError(404, "Link tidak ditemukan");
    await db.automationLink.delete({ where: { id: link.id } });
    await log(link.projectId, user.name, `Automation ${link.name}: dihapus`);
    res.json({ ok: true });
  });
}
