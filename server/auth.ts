import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Role, User } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { demoAccounts } from "../src/demoAccounts.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const maxAge = 7 * 24 * 60 * 60 * 1000;

const failures = new Map<string, { count: number; until: number }>();

// five wrong passwords lock the key for 15 minutes
export async function guardAttempts(key: string, check: () => Promise<boolean>, message: string) {
  const failed = failures.get(key);
  const active = failed && failed.until > Date.now();
  if (active && failed.count >= 5) throw new HttpError(429, "Terlalu banyak percobaan, coba 15 menit lagi");
  if (!(await check())) {
    failures.set(key, { count: active ? failed.count + 1 : 1, until: Date.now() + 15 * 60 * 1000 });
    throw new HttpError(401, message);
  }
  failures.delete(key);
}

export const isLocked = (email: string) => demoAccounts.some((account) => account.email === email);

export function assertUnlocked(user: User) {
  if (isLocked(user.email)) throw new HttpError(403, "Akun demo dikunci dan tidak bisa diubah");
}

// officers also reach the projects of the associates they supervise
export const projectScope = (user: User) =>
  user.role === "LEAD" ? {} : { members: { some: { OR: [{ userId: user.id }, { user: { officerId: user.id } }] } } };

export async function findProject(user: User, id: string) {
  const project = await db.project.findFirst({ where: { id, ...projectScope(user) } });
  if (!project) throw new HttpError(404, "Proyek tidak ditemukan");
  return project;
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt, 64)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, "hex"));
}

function cookieOptions(req?: Request) {
  const isHttps = !!req && (req.secure || req.get("x-forwarded-proto") === "https");
  return {
    httpOnly: true,
    sameSite: (isHttps ? "none" : "strict") as "none" | "strict",
    secure: isHttps,
  };
}

export async function startSession(res: Response, userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + maxAge) } });
  res.cookie("session", token, { ...cookieOptions(res.req), maxAge });
}

export async function endSession(req: Request, res: Response) {
  if (req.cookies.session) await db.session.deleteMany({ where: { tokenHash: sha256(req.cookies.session) } });
  res.clearCookie("session", cookieOptions(req));
}

export async function currentUser(req: Request): Promise<User | null> {
  if (!req.cookies.session) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(req.cookies.session) },
    include: { user: true },
  });
  return session && session.expiresAt > new Date() && session.user.active ? session.user : null;
}

export const allow =
  (...roles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: "Silakan login" });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: "Tidak punya akses" });
    res.locals.user = user;
    next();
  };
