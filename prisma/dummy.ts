// local demo data only, safe to re-run: existing users and projects are left alone
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { BugStatus, CaseStatus, ItemStatus, Priority, Severity } from "@prisma/client";
import { demoPassword } from "../src/demoAccounts.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL ??= "file:./dev.db";

const DAY = 86_400_000;
const fromNow = (days: number) => new Date(Date.now() + days * DAY);
const dateOnly = (days: number) => new Date(fromNow(days).toISOString().slice(0, 10));
const past = (seed: number, span: number) => {
  const date = fromNow(-(seed % span));
  date.setHours(9 + ((seed * 5) % 11), (seed * 17) % 60, 0, 0);
  return date > new Date() ? new Date(Date.now() - 3_600_000) : date;
};

type Mix = [ItemStatus, number][];
interface Spec {
  code: string;
  name: string;
  target: number;
  pic: { id: string; name: string; role: string };
  support: { id: string; name: string; role: string }[];
  items: Mix;
  modules: string[];
  results: CaseStatus[];
  bugs: [string, Severity, BugStatus][];
}

const docs = [
  ["TEST_PLAN", "Test plan", 1],
  ["BA_SIT", "Berita acara SIT", 6],
  ["BA_UAT", "Berita acara UAT", 10],
  ["RELEASE_NOTE", "Release note", 12],
  ["MANUAL_BOOK", "Manual book pengguna", 13],
] as const;

export async function runDummy(disconnect = true) {
  const [{ hashPassword }, { checklist }, { db }] = await Promise.all([
    import("../server/auth.ts"),
    import("../server/checklist.ts"),
    import("../server/db.ts"),
  ]);

  const passwordHash = await hashPassword(demoPassword);
  const person = (email: string, name: string, role: "OFFICER" | "ASSOCIATE") =>
    db.user.upsert({ where: { email }, update: {}, create: { email, name, role, passwordHash } });

  const ofc = await person("officer@demo.test", "Officer Demo", "OFFICER");
  const rina = await person("rina@demo.test", "Rina Officer", "OFFICER");
  const adi = await person("adi@demo.test", "Adi", "ASSOCIATE");
  const budi = await person("budi@demo.test", "Budi", "ASSOCIATE");
  const sari = await person("sari@demo.test", "Sari", "ASSOCIATE");
  const dewi = await person("dewi@demo.test", "Dewi", "ASSOCIATE");

  for (const [officer, team] of [
    [ofc, [adi, budi]],
    [rina, [sari, dewi]],
  ] as const)
    await db.user.updateMany({
      where: { id: { in: team.map((u) => u.id) }, officerId: null, role: "ASSOCIATE" },
      data: { officerId: officer.id },
    });

  const specs: Spec[] = [
    {
      code: "PNB",
      name: "Portal Nasabah",
      target: 5,
      pic: budi,
      support: [ofc],
      items: [["APPROVED", 9], ["NA", 1], ["APPROVED", 4]],
      modules: ["Login", "Saldo", "Transfer", "Mutasi"],
      results: ["PASS"],
      bugs: [
        ["Format nominal tidak pakai pemisah ribuan", "MINOR", "CLOSED"],
        ["Sesi tidak habis setelah logout", "MAJOR", "CLOSED"],
      ],
    },
    {
      code: "ABS",
      name: "Absensi Mobile",
      target: 10,
      pic: adi,
      support: [],
      items: [["APPROVED", 10], ["REVIEW", 1], ["IN_PROGRESS", 1], ["NOT_STARTED", 2]],
      modules: ["Login", "Checkin", "Cuti", "Rekap"],
      results: ["PASS", "PASS", "PASS", "PASS", "PASS", "PASS", "PASS", "FAIL"],
      bugs: [
        ["Lokasi check-in meleset saat GPS lemah", "MAJOR", "IN_PROGRESS"],
        ["Ikon cuti terpotong di layar kecil", "TRIVIAL", "OPEN"],
      ],
    },
    {
      code: "LOG",
      name: "Dashboard Logistik",
      target: 20,
      pic: sari,
      support: [rina],
      items: [["APPROVED", 5], ["IN_PROGRESS", 2], ["NOT_STARTED", 7]],
      modules: ["Login", "Pengiriman", "Gudang", "Tracking"],
      results: ["PASS", "PASS", "FAIL", "PASS", "BLOCKED", "NOT_RUN", "NOT_RUN", "NOT_RUN"],
      bugs: [
        ["Stok gudang minus setelah retur", "CRITICAL", "OPEN"],
        ["Filter tanggal tidak menyimpan pilihan", "MINOR", "READY_FOR_TEST"],
      ],
    },
    {
      code: "EPR",
      name: "E-Procurement",
      target: 45,
      pic: dewi,
      support: [rina],
      items: [["APPROVED", 1], ["IN_PROGRESS", 1], ["NOT_STARTED", 12]],
      modules: ["Login", "Vendor", "Tender", "Approval"],
      results: ["NOT_RUN"],
      bugs: [],
    },
    {
      code: "HDK",
      name: "Helpdesk Internal",
      target: 2,
      pic: adi,
      support: [budi, ofc],
      items: [["APPROVED", 12], ["REVIEW", 1], ["IN_PROGRESS", 1]],
      modules: ["Login", "Tiket", "Notifikasi", "Laporan"],
      results: ["PASS"],
      bugs: [["Email notifikasi terkirim dua kali", "MINOR", "READY_FOR_TEST"]],
    },
  ];

  for (const spec of specs) {
    if (await db.project.findUnique({ where: { code: spec.code } })) {
      console.log(`${spec.code} sudah ada, dilewati`);
      continue;
    }
    const { pic } = spec;
    const statuses = spec.items.flatMap(([status, count]) => Array<ItemStatus>(count).fill(status));
    const finished = (position: number) => statuses[position] === "APPROVED";

    const items = checklist().map((item, i) => {
      const status = statuses[i];
      const touched = status !== "NOT_STARTED" && status !== "NA";
      const worker = spec.support[0]?.role === "ASSOCIATE" && i % 3 === 2 ? spec.support[0] : pic;
      return {
        ...item,
        status,
        picId: worker.id,
        submittedById: status === "APPROVED" || status === "REVIEW" ? worker.id : null,
        dueDate: dateOnly(spec.target - 14 + i),
        evidenceUrl: touched && status !== "IN_PROGRESS" ? `https://example.com/${spec.code.toLowerCase()}/bukti-${i + 1}` : "",
        naReason: status === "NA" ? "Proyek ini tidak butuh automation" : "",
      };
    });

    let n = 0;
    const testCases = spec.modules.flatMap((module) => {
      const base = `${spec.code}-${module.toUpperCase()}-`;
      const rows = [
        ["DETAIL", "001", `${module} dengan data valid`, "Data tersimpan dan tampil benar", "HIGH"],
        ["DETAIL", "002", `${module} dengan data tidak valid`, "Muncul pesan error, data tidak tersimpan", "MEDIUM"],
        ["SIT", "001", `${module} terintegrasi dengan API`, "Data konsisten di kedua sistem", "HIGH"],
        ["UAT", "001", `${module} sesuai alur pengguna`, "Pengguna menyelesaikan alur tanpa bantuan", "MEDIUM"],
      ] as const;
      return rows.map(([type, number, scenario, expected, priority]) => {
        const status = spec.results[n % spec.results.length];
        const run = status !== "NOT_RUN";
        n++;
        return {
          type,
          code: base + number,
          module,
          scenario,
          preconditions: "Akun uji sudah aktif",
          steps: `1. Buka menu ${module}\n2. Isi data uji\n3. Simpan`,
          testData: "Data dummy",
          expected,
          priority: priority as Priority,
          status,
          actual: status === "PASS" ? "Sesuai" : status === "FAIL" ? "Tidak sesuai harapan" : status === "BLOCKED" ? "API belum siap" : "",
          testedBy: run ? pic.name : "",
          testedAt: run ? past(n * 3 + spec.target, 7) : null,
        };
      });
    });

    const logs = [
      { actorName: "Lead QA Demo", action: "Proyek dibuat", createdAt: past(13, 14) },
      ...items
        .filter((i) => i.status !== "NOT_STARTED")
        .map((i, k) => ({
          actorName: pic.name,
          action: `${i.title}: NOT_STARTED → ${i.status}`,
          createdAt: past(k * 2 + spec.target, 13),
        })),
      ...testCases
        .filter((c) => c.testedAt)
        .map((c) => ({ actorName: c.testedBy, action: `${c.code} ${c.type}: diuji`, createdAt: c.testedAt! })),
    ];

    const project = await db.project.create({
      data: {
        name: spec.name,
        code: spec.code,
        targetDate: dateOnly(spec.target),
        members: { create: [pic, ...spec.support].map((u) => ({ userId: u.id, isPrimary: u.id === pic.id })) },
        items: { create: items },
        testCases: { create: testCases },
        logs: { create: logs },
        bugs: {
          create: spec.bugs.map(([title, severity, status], i) => ({
            code: `${spec.code}-BUG-${String(i + 1).padStart(3, "0")}`,
            title,
            severity,
            status,
            priority: severity === "CRITICAL" ? "CRITICAL" : severity === "MAJOR" ? "HIGH" : "LOW",
            module: spec.modules[(i + 1) % spec.modules.length],
            environment: "Staging",
            steps: "1. Buka aplikasi\n2. Ikuti skenario uji\n3. Amati hasil",
            expected: "Berjalan sesuai requirement",
            actual: title,
            assignee: "Developer",
            reporter: pic.name,
          })),
        },
        documents: {
          create: docs
            .filter(([, , after]) => finished(after))
            .map(([kind, title]) => ({
              kind,
              title: `${title} ${spec.name}`,
              url: `https://example.com/${spec.code.toLowerCase()}/${kind.toLowerCase()}`,
              uploadedBy: pic.name,
            })),
        },
        automation: finished(8)
          ? {
              create: {
                name: "Regresi web",
                repoUrl: `https://git.example.com/qa/${spec.code.toLowerCase()}-automation`,
                framework: "Playwright",
                lastRunAt: past(1, 3),
                reportUrl: `https://example.com/${spec.code.toLowerCase()}/report`,
              },
            }
          : undefined,
      },
    });

    const reviews = items.filter((i) => i.status === "REVIEW");
    const officerId = (await db.user.findUnique({ where: { id: pic.id } }))?.officerId;
    if (officerId)
      await db.notification.createMany({
        data: reviews.map((i) => ({ userId: officerId, message: `${spec.name}: ${i.title} menunggu review`, link: `/projects/${project.id}` })),
      });
    console.log(`${spec.code} dibuat`);
  }

  if (disconnect) await db.$disconnect();
}

const isEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  await runDummy(true);
}
