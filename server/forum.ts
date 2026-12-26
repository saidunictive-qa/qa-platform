import type { User } from "@prisma/client";
import type { Express } from "express";
import { z } from "zod";
import { allow, findProject, projectScope } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { audience, notify } from "./notify.ts";

const body = z.string().trim().min(1, "Isi wajib diisi").max(5000, "Teks maksimal 5000 karakter");
const title = z.string().trim().min(1, "Judul wajib diisi").max(200);

const author = { select: { id: true, name: true } } as const;
const project = { select: { id: true, name: true } } as const;

// general threads are open to everyone, project threads follow project access
const visible = (user: User) => ({ OR: [{ projectId: null }, { project: projectScope(user) }] });

async function findThread(user: User, id: string) {
  const thread = await db.thread.findFirst({
    where: { id, ...visible(user) },
    include: { author, project, replies: { include: { author }, orderBy: { createdAt: "asc" } } },
  });
  if (!thread) throw new HttpError(404, "Diskusi tidak ditemukan");
  return thread;
}

export function forumRoutes(app: Express) {
  app.get("/api/forum", allow(), async (_req, res) => {
    res.json(
      await db.thread.findMany({
        where: visible(res.locals.user),
        include: { author, project, _count: { select: { replies: true } } },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
    );
  });

  app.get("/api/forum/:id", allow(), async (req, res) => {
    res.json(await findThread(res.locals.user, String(req.params.id)));
  });

  app.post("/api/forum", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const data = z.object({ title, body, projectId: z.string().optional() }).parse(req.body);
    const projectId = data.projectId ? (await findProject(user, data.projectId)).id : null;
    const thread = await db.thread.create({ data: { ...data, projectId, authorId: user.id } });
    if (projectId) {
      const users = await audience(projectId, { members: true, leads: true, officers: true });
      await notify(users, projectId, `Diskusi baru: ${thread.title}`, user.id, `/forum/${thread.id}`);
    }
    res.json({ id: thread.id });
  });

  app.post("/api/forum/:id/replies", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const data = z.object({ body }).parse(req.body);
    const thread = await findThread(user, String(req.params.id));
    await db.$transaction([
      db.reply.create({ data: { body: data.body, threadId: thread.id, authorId: user.id } }),
      db.thread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } }),
    ]);
    const people = [thread.authorId, ...thread.replies.map((r) => r.authorId)];
    await notify(people, thread.projectId ?? "", `${user.name} membalas: ${thread.title}`, user.id, `/forum/${thread.id}`);
    res.json({ ok: true });
  });

  app.delete("/api/forum/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const thread = await findThread(user, String(req.params.id));
    if (thread.authorId !== user.id && user.role !== "LEAD")
      throw new HttpError(403, "Hanya penulis atau Lead yang bisa menghapus");
    await db.thread.delete({ where: { id: thread.id } });
    res.json({ ok: true });
  });
}
