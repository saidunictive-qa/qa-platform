import { useEffect, useState } from "react";
import { Columns3, List, Paperclip } from "lucide-react";
import {
  api,
  type Bug,
  bugStatusLabel,
  type Doc,
  priorityLabel,
  type Severity,
  severityLabel,
  type TestCase,
  useLoad,
  useSaver,
} from "./api.ts";
import Board from "./Board.tsx";
import BugShare from "./BugShare.tsx";
import { DocLink, uploadFile } from "./Documents.tsx";
import { LogList } from "./logs.tsx";
import { Avatar, Drawer, ErrorText, Field, Form, Segmented, Tag, type Tone } from "./ui.tsx";

interface Props {
  projectId: string;
  from?: TestCase;
  openBug?: string;
  canDelete: boolean;
  changed: () => void;
}

const longFields = [
  ["steps", "Langkah"],
  ["expected", "Hasil harapan"],
  ["actual", "Hasil aktual"],
] as const;

const severityTone: Record<Severity, Tone> = { CRITICAL: "red", MAJOR: "amber", MINOR: "sky", TRIVIAL: "gray" };

const columns = (["OPEN", "REOPEN", "IN_PROGRESS", "READY_FOR_TEST", "CLOSED"] as const).map((key) => ({
  key,
  label: bugStatusLabel[key],
}));

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

function Preview({ doc }: { doc: Doc }) {
  const [logs, setLogs] = useState<Parameters<typeof LogList>[0]["logs"]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const source = `/api/documents/${doc.id}/download`;
  const isJson = /\.json$/i.test(doc.fileName);

  useEffect(() => {
    if (!isJson) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    fetch(source)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!Array.isArray(data?.console) || !Array.isArray(data?.network)) throw new Error();
        if (active) setLogs(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isJson, source]);

  if (/\.(png|jpe?g)$/i.test(doc.fileName)) return <img src={source} alt={doc.title} className="mb-1 w-full rounded-xl border border-slate-200" />;
  if (/\.(webm|mp4)$/i.test(doc.fileName)) return <video src={source} controls className="mb-1 w-full rounded-xl" />;
  if (!isJson) return null;
  if (logs) {
    return (
      <div className="mb-2">
        <p className="mb-1.5 text-xs font-semibold text-slate-600">Console &amp; Network</p>
        <LogList logs={logs} />
      </div>
    );
  }
  if (loading) return <p className="mb-1 text-xs text-slate-500">Memuat log console dan network...</p>;
  if (failed) return <p className="mb-1 text-xs text-red-600">Log console &amp; network tidak bisa dibaca.</p>;
  return null;
}

export default function Bugs({ projectId, from, openBug = "", canDelete, changed }: Props) {
  const path = `/projects/${projectId}/bugs`;
  const { data: bugs, error, reload } = useLoad<Bug[]>(path);
  const refresh = async () => {
    await reload();
    changed();
  };
  const { save, error: saveError } = useSaver<Bug>((id, body) => api(`/bugs/${id}`, "PATCH", body), refresh);
  const [draft, setDraft] = useState(from);
  const [adding, setAdding] = useState(!!from);
  const [showClosed, setShowClosed] = useState(false);
  const [fileError, setFileError] = useState("");
  const [view, setView] = useState<"board" | "list">("board");
  const [openId, setOpenId] = useState(openBug);

  const add = async (form: FormData) => {
    await api(path, "POST", { ...Object.fromEntries(form), testCaseId: draft?.id });
    setDraft(undefined);
    setAdding(false);
    await refresh();
  };

  const attempt = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setFileError("");
    } catch (e) {
      setFileError((e as Error).message);
    }
    await reload();
  };

  const attach = (bug: Bug, file?: File) =>
    file && attempt(() => uploadFile(projectId, file, { kind: "EVIDENCE", title: file.name.slice(0, 200), bugId: bug.id }));

  const detach = (doc: Doc) =>
    confirm(`Hapus bukti ${doc.fileName}? File tidak bisa dikembalikan.`) &&
    attempt(() => api(`/documents/${doc.id}`, "DELETE"));

  const visible = bugs?.filter((b) => showClosed || b.status !== "CLOSED");
  const opened = bugs?.find((b) => b.id === openId);

  const bugCard = (bug: Bug, expanded = false) => (
    <div key={bug.id} className="card mb-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-60 flex-1">
          <p className="text-xs text-slate-400">
            {bug.code} · {bug.reporter}
            {bug.testCase && ` · ${bug.testCase.code} ${bug.testCase.type}`}
          </p>
          <p className="font-medium break-words">{bug.title}</p>
        </div>
        {(
          [
            ["severity", severityLabel],
            ["priority", priorityLabel],
            ["status", bugStatusLabel],
          ] as const
        ).map(([field, labels]) => (
          <label key={field} className="grid gap-1 text-xs text-slate-500 capitalize">
            {field}
            <select
              aria-label={`${field} ${bug.code}`}
              className="input"
              value={bug[field]}
              onChange={(e) => save(bug, { [field]: e.target.value })}
            >
              {options(labels)}
            </select>
          </label>
        ))}
      </div>

      <details className="mt-2" open={expanded}>
        <summary className="cursor-pointer text-xs text-primary">Detail dan bukti ({bug.files.length} file)</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(
            [
              ["title", "Judul"],
              ["module", "Modul"],
              ["environment", "Environment"],
              ["assignee", "Assignee"],
              ["evidenceUrl", "Link bukti"],
            ] as const
          ).map(([field, label]) => (
            <Field key={field} label={label}>
              <input
                className="input"
                key={bug[field]}
                defaultValue={bug[field]}
                onBlur={(e) => e.target.value !== bug[field] && save(bug, { [field]: e.target.value })}
              />
            </Field>
          ))}
          {longFields.map(([field, label]) => (
            <Field key={field} label={label}>
              <textarea
                className="input"
                rows={3}
                key={bug[field]}
                defaultValue={bug[field]}
                onBlur={(e) => e.target.value !== bug[field] && save(bug, { [field]: e.target.value })}
              />
            </Field>
          ))}
        </div>
        {bug.evidenceUrl && (
          <a className="text-primary" href={bug.evidenceUrl} target="_blank" rel="noreferrer">
            Buka link bukti
          </a>
        )}
        {bug.files.map((doc) => (
          <div key={doc.id} className="mt-2">
            {expanded && <Preview doc={doc} />}
            <p className="flex items-center gap-2">
              <DocLink doc={doc} />
              {canDelete && (
                <button className="cursor-pointer text-xs text-red-600" onClick={() => detach(doc)}>
                  Hapus
                </button>
              )}
            </p>
          </div>
        ))}
        <label className="btn-ghost mt-2 inline-block">
          Unggah bukti
          <input
            type="file"
            className="sr-only"
            onChange={(e) => {
              void attach(bug, e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </details>
    </div>
  );

  return (
    <div className="mb-4">
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <button
          className="btn"
          onClick={() => {
            setAdding(!adding);
            setDraft(undefined);
          }}
        >
          {adding ? "Tutup form" : "Bug baru"}
        </button>
        {view === "list" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
            Tampilkan yang Closed
          </label>
        )}
        <div className="ml-auto">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "board", label: "Board", icon: <Columns3 size={17} /> },
              { value: "list", label: "List", icon: <List size={17} /> },
            ]}
          />
        </div>
      </div>

      {!opened && <ErrorText>{fileError || saveError || error}</ErrorText>}

      {adding && (
        <div className="card mb-3">
          <Form submit={add} label="Simpan bug" key={draft?.id ?? "new"}>
            {draft && <p className="text-xs text-slate-500">Dari test case {draft.code}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Judul: [Modul] masalah saat kondisi">
                <input
                  name="title"
                  className="input"
                  required
                  defaultValue={draft ? `${draft.module ? `[${draft.module}] ` : ""}${draft.scenario}`.slice(0, 300) : ""}
                />
              </Field>
              <Field label="Modul">
                <input name="module" className="input" defaultValue={draft?.module} />
              </Field>
              <Field label="Environment">
                <input name="environment" className="input" placeholder="Staging, Chrome" />
              </Field>
              <Field label="Assignee">
                <input name="assignee" className="input" />
              </Field>
              <Field label="Severity">
                <select name="severity" className="input" defaultValue="MAJOR">
                  {options(severityLabel)}
                </select>
              </Field>
              <Field label="Prioritas">
                <select name="priority" className="input" defaultValue={draft?.priority ?? "MEDIUM"}>
                  {options(priorityLabel)}
                </select>
              </Field>
              {longFields.map(([name, label]) => (
                <Field key={name} label={label}>
                  <textarea name={name} className="input" rows={3} defaultValue={draft?.[name]} />
                </Field>
              ))}
              <Field label="Link bukti">
                <input name="evidenceUrl" className="input" placeholder="https://" />
              </Field>
            </div>
          </Form>
        </div>
      )}

      {view === "board" && bugs && (
        <Board
          columns={columns}
          items={bugs}
          columnOf={(b) => b.status}
          open={(b) => setOpenId(b.id)}
          move={(b, status) => save(b, { status })}
          highlight={(b) => b.severity === "CRITICAL" && b.status !== "CLOSED"}
          card={(b) => (
            <>
              <div className="mb-2 flex items-center justify-between">
                <Tag tone={severityTone[b.severity]}>{severityLabel[b.severity]}</Tag>
                <span className="text-xs font-semibold text-slate-500">{b.code}</span>
              </div>
              <p className="font-bold break-words">{b.title}</p>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                {b.assignee ? (
                  <span className="flex items-center gap-2">
                    <Avatar name={b.assignee} small />
                    {b.assignee}
                  </span>
                ) : (
                  <span className="text-slate-400">Belum di-assign</span>
                )}
                <span className="flex items-center gap-1">
                  <Paperclip size={14} />
                  {b.files.length}
                </span>
              </div>
            </>
          )}
        />
      )}
      {view === "list" && visible?.length === 0 && <p className="card">Tidak ada bug {showClosed ? "" : "terbuka"}.</p>}
      {view === "list" && visible?.map((bug) => bugCard(bug))}
      {opened && (
        <Drawer title={`${opened.code} ${opened.title}`} onClose={() => setOpenId("")}>
          <ErrorText>{fileError || saveError}</ErrorText>
          {bugCard(opened, true)}
          <div className="card">
            <BugShare key={opened.id} bugId={opened.id} />
          </div>
        </Drawer>
      )}
    </div>
  );
}
