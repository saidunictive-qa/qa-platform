import type { ItemStatus } from "@prisma/client";

const template: [stage: string, title: string, weight: number][] = [
  ["Awal", "Requirement dan acceptance criteria", 3],
  ["Awal", "Test plan", 2],
  ["Awal", "Environment dan data uji", 2],
  ["Persiapan", "Test case", 3],
  ["Persiapan", "RTM", 1],
  ["Testing", "Bug report", 2],
  ["Testing", "SIT dan hasilnya", 3],
  ["Testing", "Regresi", 3],
  ["Testing", "Automation", 1],
  ["Testing", "Performa dan security", 1],
  ["Rilis", "UAT dan tanda tangan", 3],
  ["Rilis", "Test summary report", 2],
  ["Rilis", "Release note dan smoke test production", 2],
  ["Serah terima", "Manual book", 2],
];

export const checklist = () =>
  template.map(([stage, title, weight], position) => ({ stage, title, weight, position }));

const value = { NOT_STARTED: 0, IN_PROGRESS: 50, REVIEW: 75, APPROVED: 100 };

export function readiness(items: { status: ItemStatus; weight: number }[]) {
  let score = 0;
  let total = 0;
  for (const item of items) {
    if (item.status === "NA") continue;
    score += item.weight * value[item.status];
    total += item.weight;
  }
  // floor so 100 only means every item is approved
  return total ? Math.floor(score / total) : 0;
}
