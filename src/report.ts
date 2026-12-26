// a bug as one offline html file, so it can be sent to a chat group even while the platform is local
import { bugStatusLabel, type Bug, severityLabel } from "./api.ts";
import { consoleLine, failed, type Logs, networkLine } from "./logs.tsx";

export const sections = [
  ["environment", "Environment"],
  ["steps", "Langkah reproduksi"],
  ["expected", "Hasil yang diharapkan"],
  ["actual", "Hasil aktual"],
] as const;

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });

const lines = (title: string, rows: { text: string; bad: boolean }[]) =>
  `<h2>${title}</h2><pre>${rows.map((r) => `<span${r.bad ? ' class="bad"' : ""}>${escape(r.text)}</span>`).join("\n") || "Kosong"}</pre>`;

export async function downloadReport(bug: Bug) {
  const parts: string[] = [];
  for (const doc of bug.files.filter((d) => !d.url)) {
    const response = await fetch(`/api/documents/${doc.id}/download`);
    if (!response.ok) throw new Error(`${doc.fileName} tidak bisa diambil`);
    const blob = await response.blob();
    const name = doc.fileName.toLowerCase();
    if (/\.(png|jpe?g)$/.test(name)) parts.push(`<img alt="" src="${await dataUrl(new Blob([blob], { type: "image/jpeg" }))}">`);
    else if (/\.(webm|mp4)$/.test(name))
      parts.push(`<video controls src="${await dataUrl(new Blob([blob], { type: `video/${name.split(".").pop()}` }))}"></video>`);
    else if (name.endsWith("log.json")) {
      const logs: Logs = JSON.parse(await blob.text());
      parts.push(
        lines("Console", logs.console.map((c) => ({ text: consoleLine(c), bad: c.level === "error" }))),
        lines("Network", logs.network.map((n) => ({ text: networkLine(n), bad: failed(n) }))),
      );
    }
  }

  const html = `<!doctype html>
<html lang="id"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(bug.code)}</title>
<style>
body{max-width:860px;margin:0 auto;padding:24px;font:15px/1.5 system-ui,sans-serif;color:#2a2e33}
img,video{width:100%;margin:12px 0;border:1px solid #d8dde3;border-radius:12px}
p{white-space:pre-wrap;overflow-wrap:anywhere}
pre{background:#2a2e33;color:#fff;padding:12px;border-radius:12px;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.bad{color:#fca5a5}
</style>
<h1>${escape(`${bug.code} ${bug.title}`)}</h1>
<p>Severity ${severityLabel[bug.severity]} · Status ${bugStatusLabel[bug.status]} · Dilaporkan ${escape(bug.reporter)}</p>
${sections.map(([key, label]) => (bug[key] ? `<h2>${label}</h2><p>${escape(bug[key])}</p>` : "")).join("")}
${parts.join("\n")}
</html>`;

  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  anchor.download = `${bug.code}-laporan.html`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10_000);
}
