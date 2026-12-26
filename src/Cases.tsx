import { type ChangeEvent, useState } from "react";
import { api, type CaseType, type TestCase, typeLabel, useLoad, useSaver } from "./api.ts";
import CaseTable, { CaseStats } from "./CaseTable.tsx";
import { ErrorText, Field, Form } from "./ui.tsx";

interface Preview {
  total: number;
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
  saved: boolean;
}

interface Props {
  projectId: string;
  canDelete: boolean;
  onBug: (item: TestCase) => void;
}

export default function Cases({ projectId, canDelete, onBug }: Props) {
  const [type, setType] = useState<CaseType>("DETAIL");
  return (
    <div className="mb-4">
      <div className="mb-3 flex gap-2">
        {(Object.keys(typeLabel) as CaseType[]).map((value) => (
          <button key={value} className={type === value ? "btn" : "btn-ghost"} onClick={() => setType(value)}>
            {typeLabel[value]}
          </button>
        ))}
      </div>
      <CaseList key={type} projectId={projectId} type={type} canDelete={canDelete} onBug={onBug} />
    </div>
  );
}

function CaseList({ projectId, type, canDelete, onBug }: Props & { type: CaseType }) {
  const base = `/projects/${projectId}/cases`;
  const { data: cases, error, reload } = useLoad<TestCase[]>(`${base}?type=${type}`);
  const { save, error: saveError } = useSaver<TestCase>((id, body) => api(`/cases/${id}`, "PATCH", body), reload);
  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");

  const attempt = async (action: () => Promise<void>) => {
    setMessage("");
    try {
      await action();
      setFailure("");
    } catch (e) {
      setFailure((e as Error).message);
    }
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    setPreview(undefined);
    void attempt(async () => {
      setPreview(await api<Preview>(`${base}/import?type=${type}&dryRun=1`, "POST", chosen));
      setFile(chosen);
    });
  };

  const runImport = () =>
    attempt(async () => {
      const result = await api<Preview>(`${base}/import?type=${type}`, "POST", file);
      if (!result.saved) return setPreview(result);
      setPreview(undefined);
      setMessage(`Import selesai: ${result.created} baru, ${result.updated} diperbarui`);
      await reload();
    });

  const copy = () =>
    attempt(async () => {
      const { copied } = await api<{ copied: number }>(`${base}/copy`, "POST", { type });
      setMessage(copied ? `${copied} test case disalin dari Detail` : "Tidak ada test case baru di Detail");
      await reload();
    });

  const remove = (item: TestCase) => {
    if (!confirm(`Hapus ${item.code} dari ${typeLabel[type]}? Hasil ujinya ikut hilang dan tidak bisa dikembalikan.`)) return;
    void attempt(async () => {
      await api(`/cases/${item.id}`, "DELETE");
      await reload();
    });
  };

  const add = async (form: FormData) => {
    await api(base, "POST", { type, ...Object.fromEntries(form) });
    await reload();
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn" onClick={() => setAdding(!adding)}>
          {adding ? "Tutup form" : "Tambah test case"}
        </button>
        <label className="btn-ghost">
          Import Excel
          <input type="file" accept=".xlsx" className="sr-only" onChange={pick} />
        </label>
        <a className="btn-ghost" href={`/api${base}/export?type=${type}`}>
          Export
        </a>
        <a className="btn-ghost" href={`/api${base}/export?type=${type}&template=1`}>
          Template
        </a>
        {type !== "DETAIL" && (
          <button className="btn-ghost" onClick={copy}>
            Salin dari Detail
          </button>
        )}
      </div>

      <ErrorText>{failure || saveError || error}</ErrorText>
      {message && <p className="mb-3 rounded-lg bg-primary-soft px-3 py-2">{message}</p>}

      {preview && (
        <div className="card mb-3">
          <p className="mb-2">
            {file?.name}: {preview.total} baris, {preview.created} baru, {preview.updated} diperbarui
          </p>
          {preview.errors.slice(0, 20).map((e, i) => (
            <p key={i} className="text-red-700">
              Baris {e.row}: {e.message}
            </p>
          ))}
          {preview.errors.length > 0 && <p className="mt-1">Perbaiki file lalu pilih lagi. Belum ada yang disimpan.</p>}
          <div className="mt-3 flex gap-2">
            {!preview.errors.length && preview.total > 0 && (
              <button className="btn" onClick={runImport}>
                Import sekarang
              </button>
            )}
            <button className="btn-ghost" onClick={() => setPreview(undefined)}>
              Batal
            </button>
          </div>
        </div>
      )}

      {adding && (
        <div className="card mb-3">
          <Form submit={add} label="Simpan">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Modul">
                <input name="module" className="input" />
              </Field>
              <Field label="Skenario">
                <input name="scenario" className="input" required />
              </Field>
              <Field label="Langkah">
                <textarea name="steps" className="input" rows={3} />
              </Field>
              <Field label="Hasil harapan">
                <textarea name="expected" className="input" rows={3} />
              </Field>
            </div>
          </Form>
        </div>
      )}

      {cases && <CaseStats cases={cases} />}
      {cases?.length === 0 && <p className="card">Belum ada test case {typeLabel[type]}.</p>}
      {!!cases?.length && <CaseTable cases={cases} mode="all" save={save} remove={canDelete ? remove : undefined} onBug={onBug} />}
    </>
  );
}
