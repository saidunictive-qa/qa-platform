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

export default function SharedBug() {
  const [bug, setBug] = useState<Shared>();
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const headers = { "x-share-token": location.hash.slice(1) };
    const load = async () => {
      const data = await api<Shared>("/share/bug", "GET", undefined, headers);
      setBug(data);
      setEvidence(
        await Promise.all(
          data.files.map(async (file) => {
            const response = await fetch(`/api/share/bug/files/${file.id}`, { headers });
            if (!response.ok) throw new Error(`${file.fileName} tidak bisa diambil`);
            let blob = await response.blob();
            const name = file.fileName.toLowerCase();
            const logs: Logs | undefined = name.endsWith("log.json") ? JSON.parse(await blob.text()) : undefined;
            if (name.endsWith(".webm")) blob = new Blob([blob], { type: "video/webm" });
            return { ...file, url: URL.createObjectURL(blob), logs };
          }),
        ),
      );
    };
    load().catch((e: Error) => setError(e.message));
  }, []);

  if (!bug) return <div className="mx-auto max-w-3xl p-4">{error ? <ErrorText>{error}</ErrorText> : <p>Memuat...</p>}</div>;

  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-4">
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
      {evidence.map((file) => (
        <div key={file.id} className="card">
          {file.logs ? (
            <>
              <p className="mb-2 font-semibold">Console dan network</p>
              <LogList logs={file.logs} />
            </>
          ) : /\.(png|jpe?g)$/i.test(file.fileName) ? (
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
    </main>
  );
}
