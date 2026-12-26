import { Bug, CalendarDays, ListChecks } from "lucide-react";
import type { Project } from "./api.ts";
import { releaseStatus } from "./release.ts";
import { Avatar, Readiness, releaseTone, Tag } from "./ui.tsx";

export const shortDate = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

export default function ProjectCard({ project: p }: { project: Project }) {
  const status = releaseStatus(p.readiness, p.critical, p.major);
  const pic = p.members.find((m) => m.isPrimary);
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <Tag tone={releaseTone[status]}>{status}</Tag>
        <span className="text-xs font-semibold text-slate-500">{p.code}</span>
      </div>
      <p className="text-lg font-bold">{p.name}</p>
      <p className="mb-3 line-clamp-2 text-sm text-slate-600">
        {p.pending.length ? `${p.pending.length} item belum selesai: ${p.pending.join(", ")}` : "Semua item checklist selesai"}
      </p>
      <Readiness value={p.readiness} critical={p.critical} major={p.major} />
      {pic && (
        <div className="mt-3 flex items-center gap-3 border-b border-slate-200/70 pb-3">
          <Avatar id={pic.id} name={pic.name} />
          <div className="leading-tight">
            <p className="font-semibold">{pic.name}</p>
            <p className="text-xs text-slate-500">PIC{p.members.length > 1 && ` + ${p.members.length - 1} pendukung`}</p>
          </div>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
        <span className="flex items-center gap-1.5">
          <CalendarDays size={16} />
          {p.targetDate ? shortDate(p.targetDate) : "-"}
        </span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1" title="Test case dijalankan">
            <ListChecks size={16} />
            {p.testRun}/{p.testTotal}
          </span>
          <span className={`flex items-center gap-1 ${p.openBugs ? "font-bold text-red-600" : ""}`} title="Bug terbuka">
            <Bug size={16} />
            {p.openBugs}
          </span>
        </span>
      </div>
    </>
  );
}
