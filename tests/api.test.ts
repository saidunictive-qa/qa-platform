import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL = "file:./test.db";
process.env.WA_TOKEN = "";
process.env.WA_GROUP = "";
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), "qa-uploads-"));

let base = "";
let close: () => Promise<void>;

before(async () => {
  rmSync("prisma/test.db", { force: true });
  execSync("npx prisma db push --skip-generate", { stdio: "ignore", env: process.env });
  const { createApp } = await import("../server/app.ts");
  const { db } = await import("../server/db.ts");
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = async () => {
    server.close();
    await db.$disconnect();
  };
});

after(async () => {
  await close();
  rmSync("prisma/test.db", { force: true });
  rmSync(process.env.UPLOAD_DIR!, { recursive: true, force: true });
});

function client() {
  let cookie = "";
  return async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) => {
    const file = Buffer.isBuffer(body);
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": file ? "application/octet-stream" : "application/json", Cookie: cookie, ...headers },
      body: file ? new Uint8Array(body) : body ? JSON.stringify(body) : undefined,
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const json = res.headers.get("content-type")?.includes("json");
    return { status: res.status, data: (json ? await res.json() : Buffer.from(await res.arrayBuffer())) as any };
  };
}

test("role, assign, approval and readiness", async () => {
  const lead = client();
  const password = "Test-pass-123";
  assert.equal((await lead("/auth/setup", "POST", { name: "Lead", email: "lead@x.test", password })).status, 200);
  assert.equal((await client()("/auth/setup", "POST", { name: "B", email: "b@x.test", password })).status, 403);
  assert.equal((await client()("/projects")).status, 401);

  const ids: Record<string, string> = {};
  for (const [key, role] of [["adi", "ASSOCIATE"], ["ofc", "OFFICER"], ["other", "ASSOCIATE"]]) {
    ids[key] = (await lead("/users", "POST", { name: key, email: `${key}@x.test`, password, role })).data.id;
  }

  const project = { name: "Familia", code: "fam", targetDate: "2027-01-10", picId: ids.adi, supportIds: [ids.ofc] };
  const { data } = await lead("/projects", "POST", project);
  assert.equal((await lead("/projects", "POST", project)).status, 409);

  const login = async (key: string) => {
    const user = client();
    await user("/auth/login", "POST", { email: `${key}@x.test`, password });
    return user;
  };
  const adi = await login("adi");
  const ofc = await login("ofc");
  const other = await login("other");

  assert.equal((await adi("/users")).status, 403);
  assert.equal((await adi("/projects", "POST", project)).status, 403);
  assert.equal((await other("/projects")).data.length, 0);
  assert.equal((await other(`/projects/${data.id}`)).status, 404);

  const detail = (await adi(`/projects/${data.id}`)).data;
  assert.equal(detail.items.length, 14);
  assert.equal(detail.readiness, 0);

  const [first, second] = detail.items;
  const patch = (user: typeof adi, id: string, body: object) => user(`/items/${id}`, "PATCH", body);

  assert.equal((await patch(other, first.id, { version: 1, status: "REVIEW" })).status, 404);
  assert.equal((await patch(adi, first.id, { version: 1, status: "APPROVED" })).status, 403);
  assert.equal((await patch(adi, first.id, { version: 1, status: "NA", naReason: "x" })).status, 403);
  assert.equal((await patch(adi, first.id, { version: 1, evidenceUrl: "javascript:alert(1)" })).status, 400);
  assert.equal((await patch(adi, first.id, { version: 1, status: "REVIEW" })).status, 200);
  assert.equal((await patch(adi, first.id, { version: 1, status: "IN_PROGRESS" })).status, 409);
  assert.equal((await patch(ofc, first.id, { version: 2, status: "APPROVED" })).status, 200);
  assert.equal((await patch(adi, first.id, { version: 3, status: "IN_PROGRESS" })).status, 403);

  assert.equal((await patch(ofc, second.id, { version: 1, status: "REVIEW" })).status, 200);
  assert.equal((await patch(ofc, second.id, { version: 2, status: "APPROVED" })).status, 403);
  assert.equal((await patch(lead, second.id, { version: 2, status: "NA" })).status, 400);

  // weight 3 approved + weight 2 in review, of 30
  assert.equal((await lead(`/projects/${data.id}`)).data.readiness, 15);

  assert.equal((await patch(lead, detail.items[2].id, { version: 1, picId: ids.adi })).status, 200);
  assert.equal((await adi("/tasks")).data.length, 1);
  assert.equal((await other("/tasks")).data.length, 0);

  assert.equal((await lead(`/users/${ids.adi}`, "PATCH", { active: false })).status, 200);
  assert.equal((await adi("/projects")).status, 401);
});

test("test cases, excel import and share link", async () => {
  const password = "Test-pass-123";
  const lead = client();
  await lead("/auth/login", "POST", { email: "lead@x.test", password });
  const outsider = client();
  await outsider("/auth/login", "POST", { email: "other@x.test", password });
  const project = (await lead("/projects")).data[0];
  const cases = `/projects/${project.id}/cases`;

  const created = await lead(cases, "POST", { type: "DETAIL", module: "Login", scenario: "Password salah" });
  assert.equal(created.data.code, "FAM-LOGIN-001");
  assert.equal((await outsider(`${cases}?type=DETAIL`)).status, 404);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("x");
  sheet.addRow(["Laporan UAT"]);
  sheet.addRow(["Test Case ID", "Module", "Test Scenario", "Expected Result", "Status"]);
  sheet.addRow(["FAM-LOGIN-001", "Login", "", "Ditolak", "Passed"]);
  sheet.addRow(["", "Login", "Form kosong", "Ada peringatan", ""]);
  const file = Buffer.from(await workbook.xlsx.writeBuffer());

  const preview = await lead(`${cases}/import?type=DETAIL&dryRun=1`, "POST", file);
  assert.deepEqual([preview.data.created, preview.data.updated, preview.data.saved], [1, 1, false]);
  assert.equal((await lead(`${cases}?type=DETAIL`)).data.length, 1);
  assert.equal((await lead(`${cases}/import?type=DETAIL`, "POST", file)).data.saved, true);
  const detail = (await lead(`${cases}?type=DETAIL`)).data;
  assert.deepEqual(
    detail.map((c: any) => [c.code, c.scenario, c.status]),
    [["FAM-LOGIN-001", "Password salah", "PASS"], ["FAM-LOGIN-002", "Form kosong", "NOT_RUN"]],
  );
  assert.equal((await lead(`${cases}/import?type=DETAIL`, "POST", Buffer.from("bukan excel"))).status, 400);

  sheet.addRow(["", "Login", "Status aneh", "", "Mungkin"]);
  const bad = await lead(`${cases}/import?type=DETAIL`, "POST", Buffer.from(await workbook.xlsx.writeBuffer()));
  assert.deepEqual([bad.data.saved, bad.data.errors.length], [false, 1]);

  const exported = await lead(`${cases}/export?type=DETAIL`);
  assert.equal((await lead(`${cases}/import?type=DETAIL&dryRun=1`, "POST", exported.data)).data.updated, 2);

  assert.equal((await lead(`${cases}/copy`, "POST", { type: "UAT" })).data.copied, 2);
  assert.equal((await lead(`${cases}/copy`, "POST", { type: "UAT" })).data.copied, 0);
  const uat = (await lead(`${cases}?type=UAT`)).data;
  assert.equal(uat[0].status, "NOT_RUN");

  const share = async (body: object) => (await lead(`/projects/${project.id}/shares`, "POST", body)).data.token;
  const edit = { "x-share-token": await share({ type: "UAT", canEdit: true, days: 7, password: "rahasia1" }) };
  const view = { "x-share-token": await share({ type: "UAT", canEdit: false, days: 7 }) };
  const open = { ...edit, "x-share-password": "rahasia1" };
  const guest = client();
  const change = { guestName: "Budi", version: 1, status: "FAIL", actual: "Masuk terus" };
  const target = `/share/cases/${uat[0].id}`;

  assert.equal((await guest("/share", "GET", undefined, edit)).status, 401);
  assert.equal((await guest("/share", "GET", undefined, { ...edit, "x-share-password": "salah" })).status, 401);
  assert.equal((await guest("/share", "GET", undefined, open)).data.cases.length, 2);
  assert.equal((await guest(target, "PATCH", change, view)).status, 403);
  assert.equal((await guest(target, "PATCH", { ...change, guestName: "" }, open)).status, 400);
  assert.equal((await guest(target, "PATCH", { ...change, expected: "diganti" }, open)).status, 400);
  assert.equal((await guest(`/share/cases/${detail[0].id}`, "PATCH", change, open)).status, 404);
  assert.equal((await guest(target, "PATCH", change, open)).data.version, 2);
  assert.equal((await guest(target, "PATCH", { ...change, actual: "versi lama" }, open)).status, 409);
  assert.equal((await guest(cases + "?type=UAT", "GET", undefined, open)).status, 401);

  const after = (await lead(`${cases}?type=UAT`)).data[0];
  assert.deepEqual([after.status, after.testedBy], ["FAIL", "Budi (tamu)"]);

  const links = (await lead(`/projects/${project.id}/shares`)).data;
  assert.equal(links.length, 2);
  assert.equal(links.some((l: any) => l.tokenHash || l.passwordHash), false);
  for (const link of links) await lead(`/shares/${link.id}`, "DELETE");
  assert.equal((await guest("/share", "GET", undefined, open)).status, 404);
});

test("bugs, automation and documents", async () => {
  const password = "Test-pass-123";
  const login = async (key: string) => {
    const user = client();
    await user("/auth/login", "POST", { email: `${key}@x.test`, password });
    return user;
  };
  const lead = await login("lead");
  const ofc = await login("ofc");
  const outsider = await login("other");
  const project = (await lead("/projects")).data[0];
  const base = `/projects/${project.id}`;
  const testCase = (await lead(`${base}/cases?type=UAT`)).data[0];

  const bug = await ofc(`${base}/bugs`, "POST", { title: "Login jebol", severity: "CRITICAL", testCaseId: testCase.id });
  assert.equal(bug.data.code, "FAM-BUG-001");
  assert.equal((await outsider(`${base}/bugs`)).status, 404);
  assert.equal((await outsider(`/bugs/${bug.data.id}`, "PATCH", { version: 1, status: "CLOSED" })).status, 404);
  assert.equal((await lead(`${base}/bugs`, "POST", { title: "x", evidenceUrl: "javascript:alert(1)" })).status, 400);
  assert.equal((await lead(`${base}/cases?type=UAT`)).data[0].bugs[0].code, "FAM-BUG-001");
  assert.equal((await lead("/projects")).data[0].critical, 1);

  assert.equal((await ofc(`/bugs/${bug.data.id}`, "PATCH", { version: 1, status: "READY_FOR_TEST" })).data.version, 2);
  assert.equal((await ofc(`/bugs/${bug.data.id}`, "PATCH", { version: 1, status: "OPEN" })).status, 409);
  assert.equal((await ofc("/tasks")).data.filter((t: any) => t.status === "RETEST").length, 1);
  await ofc(`/bugs/${bug.data.id}`, "PATCH", { version: 2, status: "CLOSED" });
  assert.equal((await lead("/projects")).data[0].critical, 0);

  const repo = { name: "Web", repoUrl: "https://git.example.test/qa/web" };
  assert.equal((await lead(`${base}/automation`, "POST", { ...repo, repoUrl: "https://u:token@git.example.test/r" })).status, 400);
  assert.equal((await lead(`${base}/automation`, "POST", repo)).status, 200);
  const [link] = (await lead(`${base}/automation`)).data;
  assert.equal((await ofc(`/automation/${link.id}`, "PATCH", { lastRunAt: "2026-12-20" })).status, 200);
  assert.equal((await outsider(`/automation/${link.id}`, "PATCH", { name: "x" })).status, 404);

  const upload = (user: typeof lead, query: string) => user(`${base}/documents/upload?${query}`, "POST", Buffer.from("isi"));
  const manual = "kind=MANUAL_BOOK&title=Panduan&fileName=panduan.pdf";
  assert.equal((await upload(lead, "kind=OTHER&title=x&fileName=x.html")).status, 400);
  assert.equal((await upload(outsider, manual)).status, 404);
  assert.equal((await upload(lead, manual)).status, 200);
  assert.equal((await upload(lead, manual)).status, 200);
  assert.equal((await upload(lead, `kind=EVIDENCE&title=Foto&fileName=a.png&bugId=${bug.data.id}`)).status, 200);
  assert.equal(
    (await lead(`${base}/documents`, "POST", { kind: "BA_UAT", title: "BA", url: "https://drive.example.test/ba" })).status,
    200,
  );

  const documents = (await lead(`${base}/documents`)).data;
  assert.deepEqual(documents.map((d: any) => d.version).sort(), [1, 1, 2]);
  assert.equal(documents.some((d: any) => d.storedName), false);
  const file = documents.find((d: any) => d.fileName);
  assert.equal((await lead(`/documents/${file.id}/download`)).data.toString(), "isi");
  assert.equal((await outsider(`/documents/${file.id}/download`)).status, 404);
  assert.equal((await outsider(`/documents/${file.id}`, "DELETE")).status, 403);
  assert.equal((await lead(`/documents/${file.id}`, "DELETE")).status, 200);
  assert.equal(readdirSync(process.env.UPLOAD_DIR!).length, 2);
});

test("notifications and reports", async () => {
  const password = "Test-pass-123";
  const login = async (key: string) => {
    const user = client();
    await user("/auth/login", "POST", { email: `${key}@x.test`, password });
    return user;
  };
  const lead = await login("lead");
  const ofc = await login("ofc");
  const qa = await login("other");
  await lead("/users", "POST", { name: "new", email: "new@x.test", password, role: "ASSOCIATE" });
  const stranger = await login("new");
  const users = (await lead("/users")).data;
  const id = (name: string) => users.find((u: any) => u.name === name).id;
  for (const user of [lead, ofc, qa]) await user("/notifications/read", "POST", {});
  const unread = async (user: typeof lead) => (await user("/notifications")).data.unread;

  const project = { name: "Notif", code: "NTF", targetDate: "2020-01-01", picId: id("other"), supportIds: [id("ofc")] };
  const { data } = await lead("/projects", "POST", project);
  assert.deepEqual([await unread(qa), await unread(ofc), await unread(lead)], [1, 1, 0]);

  const item = (await lead(`/projects/${data.id}`)).data.items[0];
  await lead(`/items/${item.id}`, "PATCH", { version: 1, picId: id("other"), dueDate: "2020-01-01" });
  assert.equal(await unread(qa), 2);
  await qa(`/items/${item.id}`, "PATCH", { version: 2, status: "REVIEW" });
  assert.deepEqual([await unread(lead), await unread(ofc), await unread(qa)], [1, 2, 2]);

  const inbox = (await qa("/notifications")).data;
  assert.equal(inbox.reminders.length, 2);
  await stranger("/notifications/read", "POST", { id: inbox.items[0].id });
  assert.equal(await unread(qa), 2);
  await qa("/notifications/read", "POST", { id: inbox.items[0].id });
  assert.equal(await unread(qa), 1);

  await ofc(`/items/${item.id}`, "PATCH", { version: 3, status: "APPROVED" });
  assert.equal(await unread(qa), 2);
  await qa(`/projects/${data.id}/bugs`, "POST", { title: "Tombol mati", severity: "MAJOR" });
  assert.deepEqual([await unread(lead), await unread(ofc), await unread(qa)], [2, 3, 2]);

  assert.equal((await ofc("/reports")).status, 403);
  assert.equal((await stranger(`/projects/${data.id}/report`)).status, 404);
  const report = (await ofc(`/projects/${data.id}/report`)).data;
  assert.deepEqual([report.status, report.major, report.bugs.length, report.items.length], ["Belum siap", 1, 1, 14]);

  const team = (await lead("/reports")).data;
  const row = team.people.find((p: any) => p.name === "other");
  assert.deepEqual([row.projects, row.primary, row.openItems], [1, 1, 0]);

  const open = async (path: string) => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await lead(path)).data);
    return workbook.worksheets.map((s) => s.name);
  };
  assert.ok((await lead("/dashboard")).data.activity.length > 0);
  assert.deepEqual((await stranger("/dashboard")).data, { tested: [], activity: [] });
  assert.deepEqual(await open("/reports/export"), ["Proyek", "QA"]);
  assert.equal((await open(`/projects/${data.id}/report/export`)).length, 5);
});

test("officer supervises associates assigned by lead", async () => {
  const password = "Test-pass-123";
  const login = async (email: string) => {
    const user = client();
    assert.equal((await user("/auth/login", "POST", { email, password })).status, 200);
    return user;
  };
  const lead = await login("lead@x.test");
  const add = async (key: string, role: string) =>
    (await lead("/users", "POST", { name: key, email: `${key}@x.test`, password, role })).data.id;
  const chief = await add("chief", "OFFICER");
  const junior = await add("junior", "ASSOCIATE");
  const { data } = await lead("/projects", "POST", { name: "Sup", code: "SUP", targetDate: null, picId: junior, supportIds: [] });

  const officer = await login("chief@x.test");
  assert.equal((await officer(`/projects/${data.id}`)).status, 404);
  assert.equal((await officer(`/users/${junior}`, "PATCH", { officerId: chief })).status, 403);
  assert.equal((await lead(`/users/${chief}`, "PATCH", { officerId: chief })).status, 400);
  assert.equal((await lead(`/users/${junior}`, "PATCH", { officerId: junior })).status, 400);
  assert.equal((await lead(`/users/${junior}`, "PATCH", { officerId: chief })).status, 200);

  const detail = await officer(`/projects/${data.id}`);
  assert.equal(detail.status, 200);
  const item = detail.data.items[0];
  const worker = await login("junior@x.test");
  assert.equal((await worker(`/items/${item.id}`, "PATCH", { version: 1, status: "REVIEW", picId: junior })).status, 200);
  assert.ok((await officer("/notifications")).data.unread > 0);
  assert.equal((await officer(`/items/${item.id}`, "PATCH", { version: 2, status: "APPROVED" })).status, 200);
  assert.deepEqual((await officer("/team")).data.map((p: { id: string }) => p.id), [junior]);
  assert.equal((await worker("/team")).status, 403);

  assert.equal((await lead(`/users/${chief}`, "PATCH", { role: "ASSOCIATE" })).status, 200);
  assert.equal((await officer(`/projects/${data.id}`)).status, 404);
});

test("profile and own password", async () => {
  const password = "Test-pass-123";
  const login = async (secret: string) => {
    const user = client();
    return { user, status: (await user("/auth/login", "POST", { email: "junior@x.test", password: secret })).status };
  };
  const { user } = await login(password);
  const { user: otherDevice } = await login(password);

  const profile = (await user("/profile")).data;
  assert.equal(profile.stats.length, 4);
  assert.deepEqual(profile.projects.map((p: { name: string }) => p.name), ["Sup"]);

  assert.equal((await user("/profile", "PATCH", { name: "Junior Baru" })).data.name, "Junior Baru");
  assert.equal((await user("/profile", "PATCH", { role: "LEAD" })).data.role, "ASSOCIATE");
  assert.equal((await user("/profile", "PATCH", { newPassword: "Next-pass-123" })).status, 401);
  assert.equal((await user("/profile", "PATCH", { newPassword: "Next-pass-123", currentPassword: password })).status, 200);
  assert.equal((await user("/profile")).status, 200);
  assert.equal((await otherDevice("/profile")).status, 401);
  assert.equal((await login(password)).status, 401);
  assert.equal((await login("Next-pass-123")).status, 200);
});

test("locked demo account, photo and forum", async () => {
  const password = "Test-pass-123";
  const login = async (email: string, secret = password) => {
    const user = client();
    assert.equal((await user("/auth/login", "POST", { email, password: secret })).status, 200);
    return user;
  };
  const lead = await login("lead@x.test");
  const demo = (await lead("/users", "POST", { name: "Demo", email: "adi@demo.test", password, role: "ASSOCIATE" })).data;
  assert.equal(demo.locked, true);
  assert.equal((await lead(`/users/${demo.id}`, "PATCH", { active: false })).status, 403);
  assert.equal((await lead(`/users/${demo.id}`, "PATCH", { password: "Other-pass-123" })).status, 403);

  const locked = await login("adi@demo.test");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  assert.equal((await locked("/profile", "PATCH", { name: "X" })).status, 403);
  assert.equal((await locked("/profile/photo", "POST", jpeg)).status, 403);

  const junior = await login("junior@x.test", "Next-pass-123");
  assert.equal((await junior("/profile/photo", "POST", Buffer.from("<svg/>"))).status, 400);
  const { photo } = (await junior("/profile/photo", "POST", jpeg)).data;
  assert.deepEqual((await junior(`/photos/${photo}`)).data, jpeg);
  assert.equal((await client()(`/photos/${photo}`)).status, 401);
  assert.equal((await junior("/people")).data[0].photo, photo);
  assert.equal((await junior("/profile/photo", "DELETE")).status, 200);
  assert.equal((await junior(`/photos/${photo}`)).status, 404);

  const project = (await junior("/projects")).data[0];
  const general = (await junior("/forum", "POST", { title: "Umum", body: "Halo" })).data.id;
  const scoped = (await junior("/forum", "POST", { title: "Proyek", body: "Halo", projectId: project.id })).data.id;
  assert.equal((await locked(`/forum/${general}`)).status, 200);
  assert.equal((await locked(`/forum/${scoped}`)).status, 404);
  assert.equal((await locked("/forum", "POST", { title: "a", body: "b", projectId: project.id })).status, 404);
  assert.equal((await locked(`/forum/${general}/replies`, "POST", { body: "Siap" })).status, 200);
  assert.equal((await junior(`/forum/${general}`)).data.replies.length, 1);
  assert.ok((await junior("/notifications")).data.items.some((n: { link: string }) => n.link === `/forum/${general}`));
  assert.equal((await locked(`/forum/${general}`, "DELETE")).status, 403);
  assert.equal((await junior(`/forum/${general}`, "DELETE")).status, 200);

  await lead("/users", "POST", { name: "Officer", email: "officer@x.test", password, role: "OFFICER" });
  const officer = await login("officer@x.test");
  const owned = (await officer("/forum", "POST", { title: "Officer", body: "Halo" })).data.id;
  const other = (await locked("/forum", "POST", { title: "Associate", body: "Halo" })).data.id;
  assert.equal((await officer(`/forum/${other}`, "DELETE")).status, 403);
  assert.equal((await locked(`/forum/${owned}`, "DELETE")).status, 403);
  assert.equal((await officer(`/forum/${owned}`, "DELETE")).status, 200);
  assert.equal((await lead(`/forum/${other}`, "DELETE")).status, 200);
});

test("bug share link and whatsapp", async () => {
  const sent: URLSearchParams[] = [];
  const gateway = createServer(async (req, res) => {
    let data = "";
    for await (const chunk of req) data += chunk;
    sent.push(new URLSearchParams(data));
    res.end(JSON.stringify({ status: true }));
  });
  await new Promise<void>((done) => gateway.listen(0, "127.0.0.1", done));
  process.env.WA_API_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
  process.env.WA_TOKEN = "test";
  process.env.WA_GROUP = "123@g.us";

  const lead = client();
  assert.equal((await lead("/auth/login", "POST", { email: "lead@x.test", password: "Test-pass-123" })).status, 200);
  assert.equal((await lead("/profile", "PATCH", { phone: "abc" })).status, 400);
  assert.equal((await lead("/profile", "PATCH", { phone: "081234567890" })).data.phone, "081234567890");
  assert.equal((await lead("/profile/whatsapp-test", "POST")).status, 200);

  const project = (await lead("/projects")).data[0];
  const bug = (await lead(`/projects/${project.id}/bugs`, "POST", { title: "Untuk dev" })).data;
  await lead(`/projects/${project.id}/documents/upload?kind=EVIDENCE&title=Log&fileName=a-log.json&bugId=${bug.id}`, "POST", Buffer.from("{}"));
  for (let i = 0; i < 50 && !sent.some((m) => m.get("message")?.includes(bug.code)); i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(sent.some((m) => m.get("target")?.includes("123@g.us") && m.get("message")?.includes(bug.code)));

  const { token } = (await lead(`/bugs/${bug.id}/share`, "POST")).data;
  const headers = { "x-share-token": token };
  const guest = client();
  const shared = (await guest("/share/bug", "GET", undefined, headers)).data;
  assert.equal(shared.code, bug.code);
  assert.equal(shared.files.length, 1);
  assert.ok(!("storedName" in shared.files[0]));
  assert.equal((await guest(`/share/bug/files/${shared.files[0].id}`, "GET", undefined, headers)).status, 200);
  assert.equal((await guest(`/share/bug/files/${shared.files[0].id}`)).status, 404);
  assert.equal((await guest(`/bugs/${bug.id}`)).status, 401);
  assert.equal((await lead(`/bugs/${bug.id}/share`, "DELETE")).status, 200);
  assert.equal((await guest("/share/bug", "GET", undefined, headers)).status, 404);

  process.env.WA_TOKEN = "";
  gateway.close();
});
