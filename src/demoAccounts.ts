// local demo data only, used by the seed and the dev login page
export const demoPassword = "Demo-qa-12345";

export const demoAccounts = [
  { name: "Lead QA Demo", email: "lead@demo.test", role: "LEAD", access: "Semua proyek, tim, laporan" },
  { name: "Officer Demo", email: "officer@demo.test", role: "OFFICER", access: "Proyek sendiri dan timnya, bisa approve" },
  { name: "Adi", email: "adi@demo.test", role: "ASSOCIATE", access: "Proyek yang di-assign, tanpa approve" },
] as const;
