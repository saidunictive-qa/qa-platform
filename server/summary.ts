import type { Prisma } from "@prisma/client";
import { readiness } from "./checklist.ts";

export const withMembers = { include: { user: true } } as const;

export type ProjectRow = Prisma.ProjectGetPayload<{ include: { members: typeof withMembers; items: true; testCases: true; bugs: true } }>;

const passRate = (cases: { status: string }[]) => {
  const run = cases.filter((c) => c.status !== "NOT_RUN");
  return run.length ? Math.floor((100 * run.filter((c) => c.status === "PASS").length) / run.length) : null;
};

export const openBugs = (bugs: ProjectRow["bugs"]) => bugs.filter((b) => b.status !== "CLOSED");

export const summary = (p: ProjectRow) => ({
  passRate: passRate(p.testCases),
  testTotal: p.testCases.length,
  testRun: p.testCases.filter((c) => c.status !== "NOT_RUN").length,
  openBugs: openBugs(p.bugs).length,
  critical: openBugs(p.bugs).filter((b) => b.severity === "CRITICAL").length,
  major: openBugs(p.bugs).filter((b) => b.severity === "MAJOR").length,
  id: p.id,
  name: p.name,
  code: p.code,
  targetDate: p.targetDate?.toISOString().slice(0, 10) ?? null,
  readiness: readiness(p.items),
  members: p.members.map((m) => ({ id: m.userId, name: m.user.name, isPrimary: m.isPrimary })),
  pending: p.items.filter((i) => i.status !== "APPROVED" && i.status !== "NA").map((i) => i.title),
});
