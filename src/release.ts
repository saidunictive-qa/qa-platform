export type ReleaseStatus = "Belum siap" | "Berisiko" | "Siap rilis";

export function releaseStatus(readiness: number, critical: number, major: number): ReleaseStatus {
  if (critical > 0 || readiness < 70) return "Belum siap";
  return major > 0 || readiness < 100 ? "Berisiko" : "Siap rilis";
}
