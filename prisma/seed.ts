// local demo data only — creates the complete 6-project dataset with 7 demo accounts
import { existsSync } from "node:fs";
import { demoAccounts, demoPassword } from "../src/demoAccounts.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
process.env.DATABASE_URL ??= "file:./dev.db";

const [{ hashPassword }, { db }, { checklist }, { runDummy }] = await Promise.all([
  import("../server/auth.ts"),
  import("../server/db.ts"),
  import("../server/checklist.ts"),
  import("./dummy.ts"),
]);

if (await db.user.count()) {
  console.log("user awal sudah ada, melewati pembuatan akun dasar");
} else {
  const passwordHash = await hashPassword(demoPassword);
  const users = await Promise.all(
    demoAccounts.map(({ name, email, role }) => db.user.create({ data: { name, email, role, passwordHash } })),
  );
  const adi = users.find((u) => u.email === "adi@demo.test")!;
  if (!(await db.project.findUnique({ where: { code: "FAM" } }))) {
    await db.project.create({
      data: {
        name: "Familia",
        code: "FAM",
        members: { create: { userId: adi.id, isPrimary: true } },
        items: { create: checklist() },
      },
    });
    console.log("FAM dibuat");
  }
}

await runDummy(false);
console.log("seed lengkap selesai (7 akun, 6 proyek)");
await db.$disconnect();
