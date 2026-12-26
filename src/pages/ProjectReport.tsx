import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { bugStatusLabel, caseStatusLabel, type ProjectReport, severityLabel, statusLabel, typeLabel, useLoad } from "../api.ts";
import { ErrorText, Title } from "../ui.tsx";

function Section({ title, head, rows }: { title: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="card mb-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {!rows.length ? (
        <p className="text-slate-500">Tidak ada.</p>
      ) : (
        <table className="w-full">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="break-inside-avoid">
                {row.map((cell, j) => (
                  <td key={j} className="break-words">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function ProjectReportPage() {
  const { id } = useParams();
  const { data, error } = useLoad<ProjectReport>(`/projects/${id}/report`);
  if (!data) return <ErrorText>{error}</ErrorText>;

  return (
    <>
      <Title
        action={
          <div className="flex gap-2 print:hidden">
            <a className="btn" href={`/api/projects/${id}/report/export`}>
              Export Excel
            </a>
            <button className="btn-ghost" onClick={() => print()}>
              Cetak / PDF
            </button>
          </div>
        }
      >
        Test summary: {data.name}
      </Title>

      <div className="card mb-4">
        <p className="text-base font-semibold">Status rilis: {data.status}</p>
        <p>
          Tanggal {data.generated} · Target rilis {data.targetDate ?? "-"} · QA {data.members.map((m) => m.name).join(", ")}
        </p>
        <p>
          Kesiapan {data.readiness}% · Pass rate {data.passRate === null ? "-" : `${data.passRate}%`} · Bug terbuka{" "}
          {data.openBugs} (Critical {data.critical}, Major {data.major}) · Closed {data.closedBugs}
        </p>
      </div>

      <Section
        title="Test case"
        head={["Tipe", "Total", "Pass", "Fail", "Blocked", "Belum"]}
        rows={data.tests.map((t) => [typeLabel[t.type], t.total, t.pass, t.fail, t.blocked, t.notRun])}
      />
      <Section
        title="Bug terbuka"
        head={["ID", "Judul", "Severity", "Status", "Assignee"]}
        rows={data.bugs.map((b) => [b.code, b.title, severityLabel[b.severity], bugStatusLabel[b.status], b.assignee || "-"])}
      />
      <Section
        title="Test case Fail dan Blocked"
        head={["ID", "Tipe", "Skenario", "Status", "Hasil aktual"]}
        rows={data.failed.map((c) => [c.code, typeLabel[c.type], c.scenario, caseStatusLabel[c.status], c.actual || "-"])}
      />
      <Section
        title="Checklist"
        head={["Item", "Status", "PIC", "Bukti"]}
        rows={data.items.map((i) => [
          i.title,
          statusLabel[i.status],
          i.pic || "-",
          i.evidenceUrl ? (
            <a className="text-primary" href={i.evidenceUrl} target="_blank" rel="noreferrer">
              Buka
            </a>
          ) : (
            "-"
          ),
        ])}
      />
    </>
  );
}
