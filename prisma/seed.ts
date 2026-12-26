// local demo data only
import { hashPassword } from "../server/auth.ts";
import { db } from "../server/db.ts";
import { checklist } from "../server/checklist.ts";
import { demoAccounts, demoPassword } from "../src/demoAccounts.ts";

if (await db.user.count()) {
  console.log("database sudah berisi data, seed dilewati");
} else {
  const passwordHash = await hashPassword(demoPassword);
  const users = await Promise.all(
    demoAccounts.map(({ name, email, role }) => db.user.create({ data: { name, email, role, passwordHash } })),
  );
  const adi = users.find((u) => u.email === "adi@demo.test")!;
  await db.project.create({
    data: {
      name: "Familia",
      code: "FAM",
      members: { create: { userId: adi.id, isPrimary: true } },
      items: { create: checklist() },
    },
  });
  console.log("seed selesai");
}
await db.$disconnect();
