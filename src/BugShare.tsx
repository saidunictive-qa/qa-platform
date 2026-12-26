import { useState } from "react";
import { Copy, Download, Link2, MessageCircle } from "lucide-react";
import { api, type Bug, severityLabel } from "./api.ts";
import { downloadReport } from "./report.ts";
import { ErrorText } from "./ui.tsx";

const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);

export default function BugShare({ bugId }: { bugId: string }) {
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const attempt = async (action: () => Promise<unknown>) => {
    setError("");
    setNote("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const create = () =>
    attempt(async () => {
      const bug = await api<Bug>(`/bugs/${bugId}`);
      const { token } = await api<{ token: string }>(`/bugs/${bugId}/share`, "POST");
      const url = `${location.origin}/share/bug#${token}`;
      setLink(url);
      setText(`${bug.code} [${severityLabel[bug.severity]}] ${bug.title}\n${url}`);
    });

  const revoke = () =>
    attempt(async () => {
      await api(`/bugs/${bugId}/share`, "DELETE");
      setLink("");
      setNote("Semua link bug ini sudah dicabut");
    });

  return (
    <div className="grid w-full gap-2">
      <p className="font-semibold">Kirim ke developer</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={create}>
          <Link2 size={16} />
          Buat link
        </button>
        <button type="button" className="btn-ghost" onClick={() => attempt(async () => downloadReport(await api<Bug>(`/bugs/${bugId}`)))}>
          <Download size={16} />
          Unduh laporan
        </button>
        <button type="button" className="btn-ghost text-red-600" onClick={revoke}>
          Cabut link
        </button>
      </div>
      {link && (
        <div className="grid gap-2 rounded-xl bg-primary-soft p-3">
          <input aria-label="Link bug" readOnly value={link} className="input" onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => setNote("Link disalin"),
                  () => setNote("Salin manual dari kotak di atas"),
                )
              }
            >
              <Copy size={16} />
              Salin
            </button>
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
              <MessageCircle size={16} />
              Kirim ke WhatsApp
            </a>
          </div>
          <p className="text-sm">Berlaku 7 hari. Siapa pun yang punya link bisa melihat detail, rekaman, console, dan network.</p>
          {local && (
            <p className="text-sm font-semibold">
              Platform masih di komputer ini, jadi link belum bisa dibuka orang lain. Kirim file dari "Unduh laporan" ke grup.
            </p>
          )}
        </div>
      )}
      {note && <p role="status">{note}</p>}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
