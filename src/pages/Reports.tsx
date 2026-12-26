import { Link } from "react-router-dom";
import { roleLabel, type TeamReport, useLoad } from "../api.ts";
import { ErrorText, Title } from "../ui.tsx";

export default function Reports() {
  const { data, error } = useLoad<TeamReport>("/reports");

  return (
    <>
      <Title
        action={
          <div className="flex gap-2 print:hidden">
            <a className="btn" href="/api/reports/export">
              Export Excel
            </a>
            <button className="btn-ghost" onClick={() => print()}>
              Cetak / PDF
            </button>
          </div>
        }
      >
        Laporan
      </Title>
      <ErrorText>{error}</ErrorText>
      {data && (
        <>
          <div className="card mb-4 overflow-x-auto">
            <h2 className="mb-2 font-semibold">Per proyek</h2>
            <table className="w-full">
              <thead>
                <tr>
                  <th>Proyek</th>
                  <th>Status rilis</th>
                  <th>Kesiapan</th>
                  <th>Pass rate</th>
                  <th>Fail/Blocked</th>
                  <th>Bug terbuka</th>
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="text-primary" to={`/projects/${p.id}/report`}>
                        {p.name}
                      </Link>
                    </td>
                    <td>{p.status}</td>
                    <td>{p.readiness}%</td>
                    <td>{p.passRate === null ? "-" : `${p.passRate}%`}</td>
                    <td>{p.failed.length}</td>
                    <td>{p.openBugs}</td>
                    <td>{p.targetDate ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card overflow-x-auto">
            <h2 className="mb-2 font-semibold">Per QA</h2>
            <table className="w-full">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Role</th>
                  <th>Proyek</th>
                  <th>Sebagai PIC</th>
                  <th>Rata-rata kesiapan</th>
                  <th>Item terbuka</th>
                  <th>Lewat tenggat</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{roleLabel[p.role]}</td>
                    <td>{p.projects}</td>
                    <td>{p.primary}</td>
                    <td>{p.readiness === null ? "-" : `${p.readiness}%`}</td>
                    <td>{p.openItems}</td>
                    <td className={p.overdue ? "font-semibold text-red-600" : ""}>{p.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
