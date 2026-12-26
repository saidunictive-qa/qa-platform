import { Link, useSearchParams } from "react-router-dom";
import { type Project, useLoad } from "../api.ts";
import ProjectCard from "../ProjectCard.tsx";
import ProjectForm from "../ProjectForm.tsx";
import { ErrorText, Title } from "../ui.tsx";

export default function Projects({ lead }: { lead: boolean }) {
  const { data, error, reload } = useLoad<Project[]>("/projects");
  const [params, setParams] = useSearchParams();
  const creating = lead && params.get("new") === "1";

  return (
    <>
      <Title
        action={
          creating && (
            <button className="btn-ghost" onClick={() => setParams({})}>
              Batal
            </button>
          )
        }
      >
        {creating ? "Proyek baru" : "Proyek"}
      </Title>
      <ErrorText>{error}</ErrorText>
      {creating && (
        <div className="card mb-4">
          <ProjectForm
            done={() => {
              setParams({});
              void reload();
            }}
          />
        </div>
      )}
      {data?.length === 0 && <p className="card">Belum ada proyek.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...(data ?? [])]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => (
            <Link key={p.id} to={`/projects/${p.id}`} className="card transition hover:-translate-y-0.5">
              <ProjectCard project={p} />
            </Link>
          ))}
      </div>
    </>
  );
}
