import { useState } from "react";
import { Copy, Download, Link2, MessageCircle, Share2 } from "lucide-react";
import { api, type Bug, severityLabel } from "./api.ts";
import { downloadReport } from "./report.ts";
import { ErrorText } from "./ui.tsx";

const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

export default function BugShare({ bugId }: { bugId: string }) {
  const [link, setLink] = useState("");
  const [bugInfo, setBugInfo] = useState<Pick<Bug, "code" | "severity" | "title" | "environment">>();
  const [includeEnv, setIncludeEnv] = useState(false);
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

  // Ringkas untuk WA/Slack: tanpa daftar label anotasi otomatis
  const message = bugInfo && link
    ? [
        `${bugInfo.code} [${severityLabel[bugInfo.severity]}] ${bugInfo.title}`,
        includeEnv && bugInfo.environment ? `Perangkat: ${bugInfo.environment}` : "",
        link,
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const create = () =>
    attempt(async () => {
      const bug = await api<Bug>(`/bugs/${bugId}`);
      const { token } = await api<{ token: string }>(`/bugs/${bugId}/share`, "POST");
      const url = `${location.origin}/share/bug#${token}`;
      setBugInfo({ code: bug.code, severity: bug.severity, title: bug.title, environment: bug.environment });
      setLink(url);
    });

  const revoke = () =>
    attempt(async () => {
      await api(`/bugs/${bugId}/share`, "DELETE");
      setLink("");
      setBugInfo(undefined);
      setNote("Semua link bug ini sudah dicabut");
    });

  const shareNative = async () => {
    if (!message || !bugInfo) return;
    try {
      await navigator.share({ title: `${bugInfo.code} ${bugInfo.title}`, text: message });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("Gagal membuka menu bagikan perangkat");
    }
  };

  return (
    <div className="grid w-full gap-2">
      <p className="font-semibold">Kirim ke developer / WhatsApp</p>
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
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={includeEnv} onChange={(e) => setIncludeEnv(e.target.checked)} />
            Sertakan info perangkat (OS / layar / jaringan)
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() =>
                navigator.clipboard.writeText(message).then(
                  () => setNote("Pesan WhatsApp & link disalin"),
                  () => setNote("Salin manual dari kotak di atas"),
                )
              }
            >
              <Copy size={16} />
              Salin pesan WA
            </button>
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
              <MessageCircle size={16} />
              Kirim ke WhatsApp
            </a>
            {canNativeShare && (
              <button type="button" className="btn-ghost" onClick={shareNative}>
                <Share2 size={16} />
                Bagikan (HP)
              </button>
            )}
          </div>
          <p className="text-sm">Pesan WA dibuat ringkas tanpa daftar anotasi teks. Link berlaku 7 hari untuk melihat detail, rekaman, dan log.</p>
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
