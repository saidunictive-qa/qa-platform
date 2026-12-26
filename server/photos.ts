import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { User } from "@prisma/client";
import express, { type Express } from "express";
import { uploadDir } from "./assets.ts";
import { allow, assertUnlocked } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";

const fileName = /^photo-[0-9a-f-]{36}\.jpg$/;

async function setPhoto(user: User, photo: string) {
  await db.user.update({ where: { id: user.id }, data: { photo } });
  if (user.photo) await rm(join(uploadDir(), user.photo), { force: true });
}

export function photoRoutes(app: Express) {
  app.post(
    "/api/profile/photo",
    allow(),
    express.raw({ type: "application/octet-stream", limit: "500kb" }),
    async (req, res) => {
      const user: User = res.locals.user;
      assertUnlocked(user);
      // the browser always sends a resized jpeg
      if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 3).toString("hex") !== "ffd8ff")
        throw new HttpError(400, "Foto harus berupa gambar JPEG");
      const photo = `photo-${randomUUID()}.jpg`;
      await mkdir(uploadDir(), { recursive: true });
      await writeFile(join(uploadDir(), photo), req.body);
      await setPhoto(user, photo);
      res.json({ photo });
    },
  );

  app.delete("/api/profile/photo", allow(), async (_req, res) => {
    assertUnlocked(res.locals.user);
    await setPhoto(res.locals.user, "");
    res.json({ photo: "" });
  });

  app.get("/api/photos/:file", allow(), (req, res) => {
    const file = String(req.params.file);
    if (!fileName.test(file)) throw new HttpError(404, "Foto tidak ditemukan");
    res.set("X-Content-Type-Options", "nosniff");
    res.sendFile(file, { root: uploadDir() }, (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: "Foto tidak ditemukan" });
    });
  });

  app.get("/api/people", allow(), async (_req, res) => {
    const users = await db.user.findMany({ select: { id: true, name: true, photo: true } });
    res.json(
      users
        .filter((u) => u.photo)
        .map((u) => ({ ...u, byName: users.filter((other) => other.name === u.name).length === 1 })),
    );
  });
}
