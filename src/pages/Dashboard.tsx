import { useState } from "react";
import { Columns3, List } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { type Project, type User, useLoad } from "../api.ts";
import Board from "../Board.tsx";
import ActivityCalendar from "../ActivityCalendar.tsx";
import { TrendChart } from "../Charts.tsx";
import ProjectCard from "../ProjectCard.tsx";
import { releaseStatus } from "../release.ts";
import { ErrorText, Readiness, Segmented, Tag } from "../ui.tsx";

interface Activity {
  tested: { status: string; testedAt: string }[];
  activity: string[];
}

const columns = [
  { key: "Belum siap", label: "Belum siap" },
  { key: "Berisiko", label: "Berisiko" },
  { key: "Siap rilis", label: "Siap rilis" },
] as const;

const statusOf = (p: Project) => releaseStatus(p.readiness, p.critical, p.major);

function Stat({ title, value, tag }: { title: string; value: string | number; tag: string }) {
  return (
    <div className="card flex-1">
      <p className="text-lg">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="text-5xl font-medium tabular-nums">{value}</span>
        <Tag tone="lime">{tag}</Tag>
      </div>
    </div>
  );
}

export default function Dashboard({ user }: { user: User }) {
  const { data: projects, error } = useLoad<Project[]>("/projects");
  const { data: activity, error: activityError } = useLoad<Activity>("/dashboard");
  const [view, setView] = useState<"board" | "list">("board");
  const navigate = useNavigate();

  const list = projects ?? [];
  const bugs = list.reduce((sum, p) => sum + p.openBugs, 0);
  const critical = list.reduce((sum, p) => sum + p.critical, 0);
  const average = list.length ? Math.floor(list.reduce((sum, p) => sum + p.readiness, 0) / list.length) : 0;
  const ready = list.filter((p) => statusOf(p) === "Siap rilis").length;

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <ErrorText>{error || activityError}</ErrorText>

      <div className="mb-6 grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_0.7fr]">
        <div className="card flex flex-col">
          <h2 className="mb-2 text-xl">Hasil uji, 7 hari</h2>
          {activity && <TrendChart tested={activity.tested} />}
        </div>
        <div className="card flex flex-col">
          <ActivityCalendar heatmapTimestamps={activity?.activity ?? []} />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row lg:col-span-2 xl:col-span-1 xl:flex-col">
          <Stat title="Bug terbuka" value={bugs} tag={`${critical} Critical`} />
          <Stat title="Rata-rata kesiapan" value={`${average}%`} tag={`${ready}/${list.length} siap`} />
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">{user.role === "LEAD" ? "Semua proyek" : "Proyek saya"}</h2>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: <Columns3 size={17} /> },
            { value: "list", label: "List", icon: <List size={17} /> },
          ]}
        />
      </div>

      {projects?.length === 0 && <p className="card">Belum ada proyek.</p>}
      {!!list.length && view === "board" && (
        <Board
          columns={[...columns]}
          items={list}
          columnOf={statusOf}
          card={(p) => <ProjectCard project={p} />}
          open={(p) => navigate(`/projects/${p.id}`)}
          highlight={(p) => p.critical > 0}
        />
      )}
      {!!list.length && view === "list" && (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>PIC</th>
                <th>Kesiapan</th>
                <th>Item belum selesai</th>
                <th>Pass rate</th>
                <th>Bug Critical/Major</th>
                <th>Target rilis</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link className="font-bold text-primary" to={`/projects/${p.id}`}>
                      {p.name}
                    </Link>
                  </td>
                  <td>{p.members.find((m) => m.isPrimary)?.name}</td>
                  <td>
                    <Readiness value={p.readiness} critical={p.critical} major={p.major} />
                  </td>
                  <td>{p.pending.length}</td>
                  <td>{p.passRate === null ? "-" : `${p.passRate}%`}</td>
                  <td className={p.critical + p.major ? "font-bold text-red-600" : ""}>
                    {p.critical}/{p.major}
                  </td>
                  <td>{p.targetDate ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
