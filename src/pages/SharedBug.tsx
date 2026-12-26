import { useEffect, useState } from "react";
import { api, type Bug, bugStatusLabel, severityLabel } from "../api.ts";
import { type Logs, LogList } from "../logs.tsx";
import { sections } from "../report.ts";
import { ErrorText, Tag } from "../ui.tsx";

type Shared = Pick<Bug, "code" | "title" | "severity" | "status" | "reporter" | "environment" | "steps" | "expected" | "actual"> & {
  project: string;
  files: { id: string; fileName: string }[];
};

interface Evidence {
  id: string;
  fileName: string;
  url: string;
  logs?: Logs;
}

function parseLogs(text: string): Logs | undefined {
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data?.console) && Array.isArray(data?.network)) {
      return { console: data.console, network: data.network };
    }
  } catch {
    // invalid JSON log attachment
  }
  return undefined;
}

export default function SharedBug() {
  const [bug, setBug] = useState<Shared>();
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [error, setError] = useState("");
  const [loadingFiles, setLoadingFiles] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    const headers = { "x-share-token": location.hash.slice(1) };

    const load = async () => {
      const data = await api<Shared>("/share/bug", "GET", undefined, headers);
      if (cancelled) return;
      setBug(data);
      if (!data.files.length) return;
      setLoadingFiles(true);
      try {
        const items = await Promise.all(
          data.files.map(async (file) => {
            const response = await fetch(`/api/share/bug/files/${file.id}`, { headers });
            if (!response.ok) throw new Error(`${file.fileName} tidak bisa diambil`);
            let blob = await response.blob();
            const name = file.fileName.toLowerCase();
            const logs = name.endsWith(".json") ? parseLogs(await blob.text()) : undefined;
            if (name.endsWith(".webm")) blob = new Blob([blob], { type: "video/webm" });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            return { ...file, url, logs };
          }),
        );
        if (!cancelled) setEvidence(items);
      } finally {
        if (!cancelled) setLoadingFiles(false);
      }
    };

    load().catch((e: Error) => {
      if (!cancelled) setError(e.message);
    });

    return () => {
      cancelled = true;
      for (const url of createdUrls) URL.revokeObjectURL(url);
    };
  }, []);

  if (!bug) return <div className="mx-auto max-w-4xl p-4">{error ? <ErrorText>{error}</ErrorText> : <p>Memuat...</p>}</div>;

  const mediaFiles = evidence.filter((f) => !f.logs);
  const logFiles = evidence.filter((f) => f.logs);

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-4">
      <div className="card">
        <p className="text-sm text-slate-500">
          {bug.project} · {bug.code} · dilaporkan {bug.reporter}
        </p>
        <h1 className="mb-2 text-2xl font-bold break-words">{bug.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Tag tone={bug.severity === "CRITICAL" ? "red" : "amber"}>{severityLabel[bug.severity]}</Tag>
          <Tag tone="sky">{bugStatusLabel[bug.status]}</Tag>
        </div>
        {sections.map(
          ([key, label]) =>
            bug[key] && (
              <div key={key} className="mt-3">
                <p className="font-semibold">{label}</p>
                <p className="break-words whitespace-pre-wrap">{bug[key]}</p>
              </div>
            ),
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {loadingFiles && <p className="text-sm text-slate-500">Memuat bukti &amp; log...</p>}
      {mediaFiles.map((file) => (
        <div key={file.id} className="card">
          {/\.(png|jpe?g)$/i.test(file.fileName) ? (
            <img src={file.url} alt={file.fileName} className="w-full rounded-xl" />
          ) : /\.(webm|mp4)$/i.test(file.fileName) ? (
            <video src={file.url} controls className="w-full rounded-xl" />
          ) : (
            <a className="text-primary" href={file.url} download={file.fileName}>
              Unduh {file.fileName}
            </a>
          )}
        </div>
      ))}
      {logFiles.map((file) => (
        <div key={file.id} className="card">
          <p className="mb-2 font-semibold">Network &amp; Console</p>
          <LogList logs={file.logs!} />
        </div>
      ))}
      {!loadingFiles && !logFiles.length && (
        <div className="card text-sm text-slate-500">
          Tidak ada log Network &amp; Console yang terlampir pada bug ini. Rekam dengan ekstensi QA Capture (atau langsung dari halaman Capture Bug) agar log otomatis tersimpan.
        </div>
      )}
    </main>
  );
}
