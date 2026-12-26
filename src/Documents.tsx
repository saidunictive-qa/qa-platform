import { useState } from "react";
import { api, type Doc, type DocKind, docKindLabel, useLoad } from "./api.ts";
import { ErrorText, Field, Form } from "./ui.tsx";

export async function uploadFile(projectId: string, file: File, meta: Record<string, string>) {
  if (file.size > 50 * 1024 * 1024) throw new Error("File maksimal 50 MB");
  const query = new URLSearchParams({ ...meta, fileName: file.name });
  await api(`/projects/${projectId}/documents/upload?${query}`, "POST", file);
}

export function DocLink({ doc }: { doc: Doc }) {
  return doc.url ? (
    <a className="text-primary" href={doc.url} target="_blank" rel="noreferrer">
      Buka link
    </a>
  ) : (
    <a className="text-primary" href={`/api/documents/${doc.id}/download`}>
      Unduh {doc.fileName}
    </a>
  );
}

export default function Documents({ projectId, kinds, canDelete }: { projectId: string; kinds: DocKind[]; canDelete: boolean }) {
  const { data, error, reload } = useLoad<Doc[]>(`/projects/${projectId}/documents`);
  const [deleteError, setDeleteError] = useState("");
  const documents = data?.filter((d) => kinds.includes(d.kind));

  const add = async (form: FormData) => {
    const kind = String(form.get("kind"));
    const title = String(form.get("title"));
    const url = String(form.get("url")).trim();
    const file = form.get("file") as File;
    if (!url === !file.size) throw new Error("Isi salah satu: file atau link");
    if (file.size) await uploadFile(projectId, file, { kind, title });
    else await api(`/projects/${projectId}/documents`, "POST", { kind, title, url });
    await reload();
  };

  const remove = async (doc: Doc) => {
    if (!confirm(`Hapus ${doc.title} v${doc.version}? File tidak bisa dikembalikan.`)) return;
    try {
      await api(`/documents/${doc.id}`, "DELETE");
      setDeleteError("");
    } catch (e) {
      setDeleteError((e as Error).message);
    }
    await reload();
  };

  return (
    <div className="card mb-4">
      <ErrorText>{deleteError || error}</ErrorText>
      <Form submit={add} label="Tambah">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Jenis">
            <select name="kind" className="input">
              {kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {docKindLabel[kind]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Judul (judul sama menjadi versi baru)">
            <input name="title" className="input" required />
          </Field>
          <Field label="File">
            <input name="file" type="file" className="input" />
          </Field>
          <Field label="atau link">
            <input name="url" className="input" placeholder="https://" />
          </Field>
        </div>
      </Form>

      <div className="mt-5">
        {documents?.length === 0 && <p className="text-slate-500">Belum ada dokumen.</p>}
        {documents?.map((doc) => (
          <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-2">
            <div>
              <p className="font-medium">
                {doc.title} v{doc.version}
              </p>
              <p className="text-xs text-slate-500">
                {docKindLabel[doc.kind]} · {doc.uploadedBy} · {new Date(doc.createdAt).toLocaleDateString("id-ID")}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <DocLink doc={doc} />
              {canDelete && (
                <button className="btn-ghost text-red-600" onClick={() => remove(doc)}>
                  Hapus
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
