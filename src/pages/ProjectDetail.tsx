import { useState } from "react";
import { ArrowLeft, Bug, FileText, FlaskConical, ListChecks, Share2 } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { type ProjectDetail, type Status, statusLabel, type TestCase, type User, useLoad } from "../api.ts";
import Automation from "../Automation.tsx";
import Bugs from "../Bugs.tsx";
import Cases from "../Cases.tsx";
import Checklist from "../Checklist.tsx";
import Documents from "../Documents.tsx";
import { shortDate } from "../ProjectCard.tsx";
import ProjectForm from "../ProjectForm.tsx";
import { releaseStatus } from "../release.ts";
import Shares from "../Shares.tsx";
import { Avatar, ErrorText, Readiness, releaseTone, Segmented, Tag } from "../ui.tsx";

type Tab = "checklist" | "cases" | "bugs" | "files" | "share";
type FileTab = "manual" | "docs" | "automation";

export default function ProjectDetailPage({ user }: { user: User }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  return <Detail key={`${id}?${params}`} id={id!} user={user} tab0={params.get("tab")} bugId={params.get("bug") ?? ""} />;
}

function Detail({ id, user, tab0, bugId }: { id: string; user: User; tab0: string | null; bugId: string }) {
  const { data: project, error, reload } = useLoad<ProjectDetail>(`/projects/${id}`);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<Tab>(tab0 === "bugs" ? "bugs" : "checklist");
  const [fileTab, setFileTab] = useState<FileTab>("manual");
  const [bugFrom, setBugFrom] = useState<TestCase>();

  if (!project) return <ErrorText>{error}</ErrorText>;
  const reviewer = user.role !== "ASSOCIATE";
  const status = releaseStatus(project.readiness, project.critical, project.major);

  const open = (next: Tab) => {
    setTab(next);
    setBugFrom(undefined);
    void reload();
  };

  return (
    <>
      <div className="card mb-4">
        <Link to="/projects" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500">
          <ArrowLeft size={15} />
          Semua proyek
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
            <Tag>{project.code}</Tag>
            <Tag tone={releaseTone[status]}>{status}</Tag>
          </div>
          <div className="flex gap-2">
            <Link className="btn-ghost" to={`/projects/${project.id}/report`}>
              Laporan
            </Link>
            {user.role === "LEAD" && (
              <button className="btn" onClick={() => setEditing(!editing)}>
                {editing ? "Batal" : "Ubah proyek"}
              </button>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
          <Readiness value={project.readiness} critical={project.critical} major={project.major} />
          <p className="text-slate-600">Target rilis {project.targetDate ? shortDate(project.targetDate) : "-"}</p>
          <div className="flex flex-wrap items-center gap-4">
            {project.members.map((m) => (
              <span key={m.id} className="flex items-center gap-2">
                <Avatar id={m.id} name={m.name} small />
                {m.name}
                {m.isPrimary && <Tag tone="lime">PIC</Tag>}
              </span>
            ))}
          </div>
        </div>
      </div>

      {editing && (
        <div className="card mb-4">
          <ProjectForm
            project={project}
            done={() => {
              setEditing(false);
              void reload();
            }}
          />
        </div>
      )}

      <div className="mb-4">
        <Segmented
          value={tab}
          onChange={open}
          options={[
            { value: "checklist", label: "Checklist", icon: <ListChecks size={17} /> },
            { value: "cases", label: "Test Case", icon: <FlaskConical size={17} /> },
            { value: "bugs", label: project.openBugs ? `Bug (${project.openBugs})` : "Bug", icon: <Bug size={17} /> },
            { value: "files", label: "Dokumen", icon: <FileText size={17} /> },
            { value: "share", label: "Share", icon: <Share2 size={17} /> },
          ]}
        />
      </div>

      <ErrorText>{error}</ErrorText>

      {tab === "checklist" && <Checklist project={project} user={user} reload={reload} />}
      {tab === "cases" && (
        <Cases
          projectId={project.id}
          canDelete={reviewer}
          onBug={(item) => {
            setBugFrom(item);
            setTab("bugs");
          }}
        />
      )}
      {tab === "bugs" && <Bugs projectId={project.id} from={bugFrom} openBug={bugId} canDelete={reviewer} changed={reload} />}
      {tab === "files" && (
        <>
          <div className="mb-3">
            <Segmented
              value={fileTab}
              onChange={setFileTab}
              options={[
                { value: "manual", label: "Manual book" },
                { value: "docs", label: "Dokumen proyek" },
                { value: "automation", label: "Automation" },
              ]}
            />
          </div>
          {fileTab === "manual" && <Documents key="manual" projectId={project.id} kinds={["MANUAL_BOOK"]} canDelete={reviewer} />}
          {fileTab === "docs" && (
            <Documents
              key="docs"
              projectId={project.id}
              kinds={["TEST_PLAN", "BA_SIT", "BA_UAT", "RELEASE_NOTE", "OTHER"]}
              canDelete={reviewer}
            />
          )}
          {fileTab === "automation" && <Automation projectId={project.id} canDelete={reviewer} />}
        </>
      )}
      {tab === "share" && <Shares projectId={project.id} />}

      <details className="card mt-4">
        <summary className="cursor-pointer font-semibold">Riwayat aktivitas ({project.logs.length})</summary>
        {project.logs.map((log) => (
          <p key={log.id} className="border-t border-slate-200/60 py-1.5 text-sm">
            <span className="text-slate-400">{new Date(log.createdAt).toLocaleString("id-ID")}</span> · {log.actorName} ·{" "}
            {log.action.replace(/(?<=: |→ )(NOT_STARTED|IN_PROGRESS|REVIEW|APPROVED|NA)\b/g, (s) => statusLabel[s as Status])}
          </p>
        ))}
      </details>
    </>
  );
}
