import { useState } from "react";
import { api, type ShareLink, typeLabel, useLoad } from "./api.ts";
import { ErrorText, Field, Form } from "./ui.tsx";

export default function Shares({ projectId }: { projectId: string }) {
  const path = `/projects/${projectId}/shares`;
  const { data: links, error, reload } = useLoad<ShareLink[]>(path);
  const [created, setCreated] = useState("");
  const [revokeError, setRevokeError] = useState("");

  const create = async (form: FormData) => {
    const { token } = await api<{ token: string }>(path, "POST", {
      type: form.get("type"),
      canEdit: form.get("mode") === "edit",
      days: Number(form.get("days")),
      password: form.get("password") || undefined,
    });
    setCreated(`${location.origin}/s#${token}`);
    await reload();
  };

  const revoke = async (link: ShareLink) => {
    if (!confirm(`Cabut link ${typeLabel[link.type]}? Yang memegang link ini tidak bisa membukanya lagi.`)) return;
    try {
      await api(`/shares/${link.id}`, "DELETE");
      setRevokeError("");
      setCreated("");
    } catch (e) {
      setRevokeError((e as Error).message);
    }
    await reload();
  };

  return (
    <div className="card mb-4">
      <ErrorText>{revokeError || error}</ErrorText>
      <Form submit={create} label="Buat link">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Test case">
            <select name="type" className="input" defaultValue="UAT">
              {Object.entries(typeLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Akses">
            <select name="mode" className="input">
              <option value="view">Lihat saja</option>
              <option value="edit">Isi hasil, status, catatan</option>
            </select>
          </Field>
          <Field label="Berlaku (hari)">
            <input name="days" type="number" min={1} max={90} defaultValue={14} className="input" required />
          </Field>
          <Field label="Password (opsional)">
            <input name="password" type="password" minLength={6} className="input" autoComplete="new-password" />
          </Field>
        </div>
      </Form>

      {created && (
        <div className="mt-3 rounded-lg bg-primary-soft p-3">
          <p className="mb-2">Salin sekarang, link ini tidak ditampilkan lagi.</p>
          <div className="flex gap-2">
            <input aria-label="Link share" readOnly value={created} className="input" onFocus={(e) => e.target.select()} />
            <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(created)}>
              Salin
            </button>
          </div>
        </div>
      )}

      <h2 className="mt-5 mb-2 font-semibold">Link aktif</h2>
      {links?.length === 0 && <p className="text-slate-500">Belum ada.</p>}
      {links?.map((link) => (
        <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-2">
          <p>
            {typeLabel[link.type]} · {link.canEdit ? "bisa isi" : "lihat saja"}
            {link.hasPassword && " · pakai password"} · sampai {new Date(link.expiresAt).toLocaleDateString("id-ID")} · oleh{" "}
            {link.createdBy}
          </p>
          <button className="btn-ghost text-red-600" onClick={() => revoke(link)}>
            Cabut
          </button>
        </div>
      ))}
    </div>
  );
}
