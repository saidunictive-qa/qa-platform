import { useState } from "react";
import { api, type AutomationLink, useLoad } from "./api.ts";
import { ErrorText, Field, Form } from "./ui.tsx";

const fields = [
  ["name", "Nama (misal Web, Mobile)", "text"],
  ["repoUrl", "Link repo", "text"],
  ["branch", "Branch", "text"],
  ["framework", "Framework", "text"],
  ["lastRunAt", "Run terakhir", "date"],
  ["reportUrl", "Link report", "text"],
] as const;

const valueOf = (link: AutomationLink, field: keyof AutomationLink) =>
  field === "lastRunAt" ? (link.lastRunAt?.slice(0, 10) ?? "") : String(link[field]);

export default function Automation({ projectId, canDelete }: { projectId: string; canDelete: boolean }) {
  const path = `/projects/${projectId}/automation`;
  const { data: links, error, reload } = useLoad<AutomationLink[]>(path);
  const [saveError, setSaveError] = useState("");

  const attempt = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setSaveError("");
    } catch (e) {
      setSaveError((e as Error).message);
    }
    await reload();
  };

  const add = async (form: FormData) => {
    const data = Object.fromEntries(form);
    await api(path, "POST", { ...data, branch: data.branch || "main", lastRunAt: data.lastRunAt || null });
    await reload();
  };

  const remove = (link: AutomationLink) =>
    confirm(`Hapus link automation ${link.name}?`) && attempt(() => api(`/automation/${link.id}`, "DELETE"));

  return (
    <div className="mb-4">
      <ErrorText>{saveError || error}</ErrorText>

      {links?.map((link) => (
        <div key={link.id} className="card mb-2">
          <div className="grid gap-3 sm:grid-cols-3">
            {fields.map(([field, label, type]) => (
              <Field key={field} label={label}>
                <input
                  type={type}
                  className="input"
                  key={valueOf(link, field)}
                  defaultValue={valueOf(link, field)}
                  onBlur={(e) =>
                    e.target.value !== valueOf(link, field) &&
                    attempt(() => api(`/automation/${link.id}`, "PATCH", { [field]: e.target.value || (type === "date" ? null : "") }))
                  }
                />
              </Field>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-4">
            <a className="text-primary" href={link.repoUrl} target="_blank" rel="noreferrer">
              Buka repo
            </a>
            {link.reportUrl && (
              <a className="text-primary" href={link.reportUrl} target="_blank" rel="noreferrer">
                Buka report
              </a>
            )}
            {canDelete && (
              <button className="btn-ghost ml-auto text-red-600" onClick={() => remove(link)}>
                Hapus
              </button>
            )}
          </div>
        </div>
      ))}

      <div className="card">
        <h2 className="mb-3 font-semibold">Tambah link automation</h2>
        <Form submit={add} label="Tambah">
          <div className="grid gap-3 sm:grid-cols-3">
            {fields.map(([field, label, type]) => (
              <Field key={field} label={label}>
                <input name={field} type={type} className="input" required={field === "name" || field === "repoUrl"} />
              </Field>
            ))}
          </div>
        </Form>
      </div>
    </div>
  );
}
