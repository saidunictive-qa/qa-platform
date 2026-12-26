import { Link } from "react-router-dom";
import { statusLabel, type Task, useLoad } from "../api.ts";
import { ErrorText, Title } from "../ui.tsx";

export default function Tasks() {
  const { data, error } = useLoad<Task[]>("/tasks");
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <>
      <Title>Tugas Saya</Title>
      <ErrorText>{error}</ErrorText>
      {data?.length === 0 && <p className="card">Tidak ada tugas. Item muncul di sini setelah kamu jadi PIC-nya.</p>}
      {data && data.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th>Item</th>
                <th>Proyek</th>
                <th>Status</th>
                <th>Tenggat</th>
              </tr>
            </thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.id}>
                  <td>{t.title}</td>
                  <td>
                    <Link className="text-primary" to={`/projects/${t.projectId}`}>
                      {t.projectName}
                    </Link>
                  </td>
                  <td>{t.status === "RETEST" ? "Retest" : statusLabel[t.status]}</td>
                  <td className={t.dueDate && t.dueDate < today ? "font-semibold text-red-600" : ""}>{t.dueDate ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
