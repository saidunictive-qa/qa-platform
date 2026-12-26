import { Link } from "react-router-dom";
import { roleLabel, statusLabel, type TeamMember } from "./api.ts";
import { Avatar, releaseTone, Tag } from "./ui.tsx";

export default function TeamCard({ person }: { person: TeamMember }) {
  const today = new Date().toLocaleDateString("en-CA");
  return (
    <article className="card">
      <div className="flex items-center gap-3">
        <Avatar id={person.id} name={person.name} />
        <div className="flex-1 leading-tight">
          <p className="font-bold">{person.name}</p>
          <p className="text-xs text-slate-500">{roleLabel[person.role]}</p>
        </div>
        {person.overdue > 0 && <Tag tone="red">{person.overdue} lewat tenggat</Tag>}
      </div>

      <p className="mt-3 text-sm text-slate-600">
        {person.projects} proyek, {person.openItems} item terbuka
        {person.readiness !== null && `, rata-rata kesiapan ${person.readiness}%`}
      </p>

      <ul className="mt-3 grid gap-2">
        {person.projectList.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <Link className="font-semibold text-primary" to={`/projects/${p.id}`}>
              {p.name}
            </Link>
            <Tag tone={releaseTone[p.status]}>{p.readiness}%</Tag>
          </li>
        ))}
      </ul>

      {person.tasks.length > 0 && (
        <details className="mt-3 border-t border-slate-200/70 pt-3 text-sm">
          <summary className="cursor-pointer font-semibold">Tugas terbuka ({person.tasks.length})</summary>
          {person.tasks.map((t) => (
            <Link key={t.id} to={`/projects/${t.projectId}`} className="block border-t border-slate-200/60 py-1.5">
              {t.title}
              <span className="block text-xs text-slate-500">
                {t.projectName} · {statusLabel[t.status]}
                {t.dueDate && <span className={t.dueDate < today ? "font-bold text-red-600" : ""}> · {t.dueDate}</span>}
              </span>
            </Link>
          ))}
        </details>
      )}
    </article>
  );
}
