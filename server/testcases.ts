import type { CaseType, TestCase, User } from "@prisma/client";
import express, { type Express } from "express";
import { z } from "zod";
import { allow, findProject, projectScope } from "./auth.ts";
import { db } from "./db.ts";
import { HttpError } from "./errors.ts";
import { buildWorkbook, parsePriority, parseStatus, parseWorkbook, statusText } from "./excel.ts";

export const caseType = z.enum(["DETAIL", "SIT", "UAT"]);
const long = z.string().max(5000, "Teks maksimal 5000 karakter");

export const caseFields = z.object({
  module: z.string().trim().max(100),
  scenario: z.string().trim().min(1, "Skenario wajib diisi").max(500),
  preconditions: long,
  steps: long,
  testData: long,
  expected: long,
  actual: long,
  status: z.enum(["NOT_RUN", "PASS", "FAIL", "BLOCKED"]),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  notes: long,
});

type Changes = Partial<z.infer<typeof caseFields>>;

function nextCode(used: Set<string>, projectCode: string, module: string) {
  const slug = module.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 10) || "UMUM";
  const prefix = `${projectCode}-${slug}-`;
  let max = 0;
  for (const code of used) {
    if (code.startsWith(prefix)) max = Math.max(max, Number(code.slice(prefix.length)) || 0);
  }
  const code = prefix + String(max + 1).padStart(3, "0");
  used.add(code);
  return code;
}

const usedCodes = async (projectId: string) =>
  new Set((await db.testCase.findMany({ where: { projectId }, select: { code: true } })).map((c) => c.code));

const log = (projectId: string, actorName: string, action: string) =>
  db.activityLog.create({ data: { projectId, actorName, action } });

export async function updateCase(item: TestCase, version: number, changes: Changes, actor: string) {
  const fields = (Object.keys(changes) as (keyof Changes)[]).filter((key) => changes[key] !== item[key]);
  if (!fields.length) return item.version;
  const statusChanged = fields.includes("status");

  const { count } = await db.testCase.updateMany({
    where: { id: item.id, version },
    data: {
      ...changes,
      testedBy: statusChanged ? actor : undefined,
      testedAt: statusChanged ? new Date() : undefined,
      version: { increment: 1 },
    },
  });
  if (!count) throw new HttpError(409, "Test case sudah diubah orang lain, perubahanmu tidak disimpan");

  const detail = statusChanged
    ? `${statusText[item.status]} → ${statusText[changes.status!]}`
    : `diperbarui (${fields.join(", ")})`;
  await log(item.projectId, actor, `${item.code} ${item.type}: ${detail}`);
  return version + 1;
}

export function testCaseRoutes(app: Express) {
  app.get("/api/projects/:id/cases", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const type = caseType.parse(req.query.type);
    res.json(
      await db.testCase.findMany({
        where: { projectId: project.id, type },
        include: { bugs: { select: { code: true, status: true } } },
        orderBy: { code: "asc" },
      }),
    );
  });

  app.post("/api/projects/:id/cases", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const { type, ...data } = caseFields.partial().required({ scenario: true }).extend({ type: caseType }).parse(req.body);
    const code = nextCode(await usedCodes(project.id), project.code, data.module ?? "");
    await db.testCase.create({ data: { ...data, type, code, projectId: project.id } });
    await log(project.id, res.locals.user.name, `${code} ${type}: dibuat`);
    res.json({ code });
  });

  app.patch("/api/cases/:id", allow(), async (req, res) => {
    const user: User = res.locals.user;
    const { version, ...changes } = caseFields.partial().extend({ version: z.number().int() }).parse(req.body);
    const item = await db.testCase.findFirst({ where: { id: String(req.params.id), project: projectScope(user) } });
    if (!item) throw new HttpError(404, "Test case tidak ditemukan");
    res.json({ version: await updateCase(item, version, changes, user.name) });
  });

  app.delete("/api/cases/:id", allow("LEAD", "OFFICER"), async (req, res) => {
    const user: User = res.locals.user;
    const item = await db.testCase.findFirst({ where: { id: String(req.params.id), project: projectScope(user) } });
    if (!item) throw new HttpError(404, "Test case tidak ditemukan");
    await db.testCase.delete({ where: { id: item.id } });
    await log(item.projectId, user.name, `${item.code} ${item.type}: dihapus`);
    res.json({ ok: true });
  });

  // copies scenarios only, results start empty
  app.post("/api/projects/:id/cases/copy", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const { type } = z.object({ type: z.enum(["SIT", "UAT"]) }).parse(req.body);
    const all = await db.testCase.findMany({ where: { projectId: project.id, type: { in: ["DETAIL", type] } } });
    const existing = new Set(all.filter((c) => c.type === type).map((c) => c.code));
    const missing = all.filter((c) => c.type === "DETAIL" && !existing.has(c.code));

    await db.$transaction(
      missing.map(({ code, module, scenario, preconditions, steps, testData, expected, priority }) =>
        db.testCase.create({
          data: { projectId: project.id, type, code, module, scenario, preconditions, steps, testData, expected, priority },
        }),
      ),
    );
    if (missing.length) await log(project.id, res.locals.user.name, `${missing.length} test case disalin ke ${type}`);
    res.json({ copied: missing.length });
  });

  app.get("/api/projects/:id/cases/export", allow(), async (req, res) => {
    const project = await findProject(res.locals.user, String(req.params.id));
    const type: CaseType = caseType.parse(req.query.type);
    const template = req.query.template === "1";
    const cases = template
      ? []
      : await db.testCase.findMany({ where: { projectId: project.id, type }, orderBy: { code: "asc" } });
    res.attachment(`${project.code}-${template ? "template" : type}.xlsx`);
    res.send(await buildWorkbook(cases, type));
  });

  app.post(
    "/api/projects/:id/cases/import",
    allow(),
    express.raw({ type: "application/octet-stream", limit: "2mb" }),
    async (req, res) => {
      const user: User = res.locals.user;
      const project = await findProject(user, String(req.params.id));
      const type = caseType.parse(req.query.type);
      if (!Buffer.isBuffer(req.body)) throw new HttpError(400, "File tidak terkirim");

      const rows = await parseWorkbook(req.body);
      const used = await usedCodes(project.id);
      for (const { values } of rows) if (values.code) used.add(values.code);
      const existing = new Map(
        (await db.testCase.findMany({ where: { projectId: project.id, type } })).map((c) => [c.code, c]),
      );

      const errors: { row: number; message: string }[] = [];
      const seen = new Set<string>();
      const creates: (Changes & { code: string; scenario: string })[] = [];
      const updates: { item: TestCase; changes: Changes }[] = [];

      for (const { row, values } of rows) {
        const { code, status, priority, ...rest } = values;
        const fail = (message: string) => errors.push({ row, message });
        if (code && code.length > 60) fail("ID maksimal 60 karakter");
        if (code && seen.has(code)) fail(`ID ${code} dobel di file`);
        if (code) seen.add(code);

        const input: Record<string, unknown> = { ...rest };
        if (status) input.status = parseStatus(status) ?? status;
        if (priority) input.priority = parsePriority(priority) ?? priority;
        const parsed = caseFields.partial().safeParse(input);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          fail(`Kolom ${String(issue.path[0])} tidak valid`);
          continue;
        }

        const item = code ? existing.get(code) : undefined;
        if (item) updates.push({ item, changes: parsed.data });
        else if (!parsed.data.scenario) fail("Skenario kosong");
        else {
          const data = { ...parsed.data, scenario: parsed.data.scenario };
          creates.push({ ...data, code: code ?? nextCode(used, project.code, data.module ?? "") });
        }
      }

      const result = { total: rows.length, created: creates.length, updated: updates.length, errors, saved: false };
      if (req.query.dryRun === "1" || errors.length) return void res.json(result);

      const stamp = { testedBy: user.name, testedAt: new Date() };
      await db.$transaction([
        ...creates.map((data) =>
          db.testCase.create({
            data: { ...data, type, projectId: project.id, ...(data.status && data.status !== "NOT_RUN" ? stamp : {}) },
          }),
        ),
        ...updates.map(({ item, changes }) =>
          db.testCase.update({
            where: { id: item.id },
            data: {
              ...changes,
              ...(changes.status && changes.status !== item.status ? stamp : {}),
              version: { increment: 1 },
            },
          }),
        ),
      ]);
      await log(project.id, user.name, `Import Excel ${type}: ${creates.length} baru, ${updates.length} diperbarui`);
      res.json({ ...result, saved: true });
    },
  );
}
