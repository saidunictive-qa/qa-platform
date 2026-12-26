import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CircleStop, Monitor, Terminal, Trash2, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Priority, type Project, type Severity, severityLabel, type User, useLoad } from "../api.ts";
import BugShare from "../BugShare.tsx";
import { uploadFile } from "../Documents.tsx";
import { type Draft, listDrafts, putDraft, removeDraft } from "../drafts.ts";
import { failed, LogList } from "../logs.tsx";
import { burnVideo, ImageMarker, renderImage, VideoMarker } from "../marks.tsx";
import { ErrorText, Field, Tag, Title } from "../ui.tsx";

const maxSeconds = 90;
const priorityFor: Record<Severity, Priority> = { CRITICAL: "CRITICAL", MAJOR: "HIGH", MINOR: "MEDIUM", TRIVIAL: "LOW" };

function device(agent: string) {
  const browser = /Edg\/(\d+)/.exec(agent) ?? /Firefox\/(\d+)/.exec(agent) ?? /Chrome\/(\d+)/.exec(agent);
  const name = agent.includes("Edg/") ? "Edge" : agent.includes("Firefox/") ? "Firefox" : "Chrome";
  const os = /Windows|Android|iPhone|Mac OS X|Linux/.exec(agent)?.[0] ?? "";
  return [browser ? `${name} ${browser[1]}` : "", os].filter(Boolean).join(", ");
}

const hereAndNow = () => `${device(navigator.userAgent)}, ${screen.width}x${screen.height}`;

const blank = (owner: string, projectId = ""): Draft => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  owner,
  savedAt: Date.now(),
  imageMarks: [],
  videoMarks: [],
  environment: hereAndNow(),
  fields: { projectId, severity: "MAJOR", title: "", steps: "", expected: "", actual: "" },
  uploaded: [],
});

const hasContent = (d: Draft) => !!(d.image || d.video || d.logs || d.fields.title);

export default function Capture({ user }: { user: User }) {
  const { data: projects, error } = useLoad<Project[]>("/projects");
  const [draft, setDraft] = useState(() => blank(user.id));
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ id: string; code: string; projectId: string }>();
  const recorder = useRef<MediaRecorder>(undefined);
  const videoUrl = useMemo(() => draft.video && URL.createObjectURL(draft.video), [draft.video]);
  useEffect(() => () => void (videoUrl && URL.revokeObjectURL(videoUrl)), [videoUrl]);

  const refresh = () =>
    listDrafts(user.id).then(setDrafts, () => setMessage("Draft tidak bisa disimpan di browser ini"));
  const keep = (value: Draft) => putDraft({ ...value, savedAt: Date.now() }).then(refresh, () => setMessage("Draft gagal disimpan"));

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (!hasContent(draft)) return;
    const timer = setTimeout(() => void keep(draft), 300);
    return () => clearTimeout(timer);
  }, [draft]);

  const change = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  // a second capture of the same kind starts a new draft and keeps the previous one
  const add = (patch: Partial<Draft>) => {
    setResult(undefined);
    setMessage("");
    setDraft((current) => {
      const taken =
        current.bug || (patch.image && current.image) || (patch.video && current.video) || (patch.logs && current.logs);
      if (!taken) return { ...current, ...patch };
      void keep(current);
      return { ...blank(user.id, current.fields.projectId), ...patch };
    });
  };

  // the browser extension hands over its capture through a window message
  useEffect(() => {
    let received = false;
    const receive = async (event: MessageEvent) => {
      if (event.source !== window || event.origin !== location.origin || event.data?.type !== "qa-capture") return;
      received = true;
      const { screenshot, video: clip, logs: captured, url, agent, viewport } = event.data.capture;
      const patch: Partial<Draft> = { environment: `${captured?.url ?? url} | ${device(agent)}, ${viewport}`.slice(0, 200) };
      if (typeof clip === "string" && clip.startsWith("data:video/webm")) patch.video = await (await fetch(clip)).blob();
      if (typeof screenshot === "string" && screenshot.startsWith("data:image/")) patch.image = screenshot;
      if (captured) patch.logs = { console: captured.console ?? [], network: captured.network ?? [] };
      add(patch);
    };
    window.addEventListener("message", receive);
    const timers = [0, 400, 1500].map((delay) =>
      setTimeout(() => !received && window.postMessage({ type: "qa-capture-ready" }, location.origin), delay),
    );
    return () => {
      window.removeEventListener("message", receive);
      timers.forEach(clearTimeout);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const share = () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });

  const screenshot = async () => {
    try {
      const stream = await share();
      const player = document.createElement("video");
      player.srcObject = stream;
      await player.play();
      // let the share picker disappear before grabbing the frame
      await new Promise((done) => setTimeout(done, 400));
      const frame = document.createElement("canvas");
      frame.width = player.videoWidth;
      frame.height = player.videoHeight;
      frame.getContext("2d")!.drawImage(player, 0, 0);
      stream.getTracks().forEach((t) => t.stop());
      add({ image: frame.toDataURL("image/jpeg", 0.9) });
    } catch {
      setMessage("Screenshot dibatalkan atau tidak didukung browser ini");
    }
  };

  const record = async () => {
    try {
      const stream = await share();
      const chunks: Blob[] = [];
      const media = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 1_500_000 });
      const limit = setTimeout(() => media.state === "recording" && media.stop(), maxSeconds * 1000);
      media.ondataavailable = (e) => chunks.push(e.data);
      media.onstop = () => {
        clearTimeout(limit);
        stream.getTracks().forEach((t) => t.stop());
        add({ video: new Blob(chunks, { type: "video/webm" }) });
        setRecording(false);
      };
      // the browser's own "stop sharing" button ends the recording too
      stream.getVideoTracks()[0].onended = () => media.state === "recording" && media.stop();
      media.start(1000);
      recorder.current = media;
      setRecording(true);
      setMessage("");
    } catch {
      setMessage("Rekaman dibatalkan atau tidak didukung browser ini");
    }
  };

  const open = async (next: Draft) => {
    if (hasContent(draft)) await keep(draft);
    setResult(undefined);
    setMessage("");
    setDraft(next);
  };

  const discard = async (target: Draft) => {
    if (!confirm(`Hapus draft "${target.fields.title || "Tanpa judul"}"? Rekamannya tidak bisa dikembalikan.`)) return;
    if (target.id === draft.id) setDraft(blank(user.id));
    await removeDraft(target.id);
    await refresh();
  };

  const save = async () => {
    let current = draft;
    const { projectId, severity, title, steps, expected, actual } = current.fields;
    const step = (patch: Partial<Draft>) => {
      current = { ...current, ...patch };
      setDraft(current);
      return keep(current);
    };
    if (!current.bug) {
      const bug = await api<{ id: string; code: string }>(`/projects/${projectId}/bugs`, "POST", {
        title,
        severity,
        priority: priorityFor[severity as Severity],
        steps,
        expected,
        actual,
        environment: current.environment,
      });
      await step({ bug: { ...bug, projectId } });
    }
    const bug = current.bug!;

    const files: [string, () => Promise<Blob>, string][] = [];
    const { image, video, logs, imageMarks, videoMarks } = current;
    if (image) files.push(["Screenshot", () => renderImage(image, imageMarks), "screenshot.jpg"]);
    if (video)
      files.push([
        "Rekaman layar",
        async () => {
          if (!videoMarks.length) return video;
          setBusy("Menggabungkan coretan ke video, jangan pindah tab...");
          return burnVideo(video, videoMarks);
        },
        "rekaman.webm",
      ]);
    if (logs) files.push(["Log console dan network", async () => new Blob([JSON.stringify(logs, null, 2)]), "log.json"]);
    for (const [name, build, suffix] of files) {
      if (current.uploaded.includes(name)) continue;
      const blob = await build();
      setBusy("Menyimpan...");
      await uploadFile(bug.projectId, new File([blob], `${bug.code}-${suffix}`), { kind: "EVIDENCE", title: name, bugId: bug.id });
      await step({ uploaded: [...current.uploaded, name] });
    }
    await removeDraft(current.id);
    await refresh();
    setResult(bug);
    setDraft(blank(user.id, bug.projectId));
  };

  const field = (name: keyof Draft["fields"]) => ({
    name,
    value: draft.fields[name],
    onChange: (e: { target: { value: string } }) => change({ fields: { ...draft.fields, [name]: e.target.value } }),
  });

  const others = drafts.filter((d) => d.id !== draft.id);
  const failedRequests = draft.logs?.network.filter(failed).length ?? 0;
  const consoleErrors = draft.logs?.console.filter((c) => c.level === "error").length ?? 0;

  return (
    <>
      <Title>Capture Bug</Title>
      <ErrorText>{message || error}</ErrorText>

      <fieldset disabled={!!busy} className="min-w-0">
        <div className="card mb-4">
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={screenshot} disabled={recording}>
              <Camera size={17} />
              Screenshot layar
            </button>
            {recording ? (
              <button className="btn bg-red-600!" onClick={() => recorder.current?.stop()}>
                <CircleStop size={17} />
                Stop rekam
              </button>
            ) : (
              <button className="btn" onClick={record}>
                <Video size={17} />
                Rekam layar
              </button>
            )}
            <label className="btn-ghost">
              <Monitor size={17} />
              Pilih gambar
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => add({ image: String(reader.result) });
                  reader.readAsDataURL(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Rekaman maksimal {maxSeconds} detik, bisa dikotaki dan dicoret setelah direkam. Log console dan network ikut terkirim
            kalau capture dibuat dari ekstensi QA Capture (folder <code>extension</code>, cara pasang ada di README).
          </p>
        </div>

        {others.length > 0 && (
          <div className="card mb-4">
            <p className="mb-2 font-semibold">Draft ({others.length})</p>
            <ul className="grid gap-2">
              {others.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{d.fields.title || "Tanpa judul"}</span>
                    <span className="text-xs text-slate-400">
                      {new Date(d.savedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                      {[d.video && "rekaman", d.image && "screenshot", d.logs && "log", d.bug?.code].filter(Boolean).map((x) => ` · ${x}`)}
                    </span>
                  </span>
                  <button type="button" className="btn-ghost" onClick={() => open(d)}>
                    Buka
                  </button>
                  <button type="button" className="btn-ghost text-red-600" aria-label="Hapus draft" onClick={() => discard(d)}>
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {result && (
          <div className="card mb-4 grid justify-items-start gap-3">
            <Tag tone="lime">Tersimpan</Tag>
            <p className="text-xl font-bold">{result.code} dibuat beserta buktinya</p>
            <Link className="btn" to={`/projects/${result.projectId}?tab=bugs&bug=${result.id}`}>
              Buka bug
            </Link>
            <BugShare bugId={result.id} />
          </div>
        )}

        {draft.image && (
          <div className="card mb-4">
            <div className="mb-2 flex justify-between gap-2">
              <p className="font-semibold">Screenshot</p>
              <button type="button" className="btn-ghost text-red-600" onClick={() => change({ image: undefined, imageMarks: [] })}>
                <Trash2 size={16} />
                Buang
              </button>
            </div>
            <ImageMarker key={draft.id} image={draft.image} shapes={draft.imageMarks} change={(imageMarks) => change({ imageMarks })} />
          </div>
        )}

        {videoUrl && (
          <div className="card mb-4">
            <div className="mb-2 flex justify-between gap-2">
              <p className="font-semibold">Rekaman layar</p>
              <button type="button" className="btn-ghost text-red-600" onClick={() => change({ video: undefined, videoMarks: [] })}>
                <Trash2 size={16} />
                Buang
              </button>
            </div>
            <VideoMarker key={draft.id} src={videoUrl} shapes={draft.videoMarks} change={(videoMarks) => change({ videoMarks })} />
          </div>
        )}

        {draft.logs && (
          <div className="card mb-4">
            <p className="mb-2 flex flex-wrap items-center gap-2 font-semibold">
              <Terminal size={16} />
              Log terbawa
              <Tag tone={consoleErrors ? "red" : "gray"}>{consoleErrors} error console</Tag>
              <Tag tone={failedRequests ? "red" : "gray"}>{failedRequests} request gagal</Tag>
            </p>
            <p className="mb-2 text-sm text-slate-500">Cek dulu, jangan sampai ada data rahasia yang ikut tersimpan.</p>
            <LogList logs={draft.logs} />
            <button type="button" className="btn-ghost mt-2 text-red-600" onClick={() => change({ logs: undefined })}>
              Jangan sertakan log
            </button>
          </div>
        )}

        <form
          className="card grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("Menyimpan...");
            setMessage("");
            try {
              await save();
            } catch (failure) {
              setMessage((failure as Error).message);
            }
            setBusy("");
          }}
        >
          {draft.bug && <p className="text-sm">{draft.bug.code} sudah dibuat, tinggal mengunggah sisa buktinya.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Proyek">
              <select className="input" required {...field("projectId")}>
                <option value="">Pilih proyek</option>
                {projects?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Severity">
              <select className="input" {...field("severity")}>
                {Object.entries(severityLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Judul bug">
            <input className="input" required maxLength={300} {...field("title")} />
          </Field>
          <Field label="Langkah reproduksi">
            <textarea className="input min-h-24" maxLength={5000} {...field("steps")} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Hasil yang diharapkan">
              <textarea className="input" maxLength={5000} {...field("expected")} />
            </Field>
            <Field label="Hasil aktual">
              <textarea className="input" maxLength={5000} {...field("actual")} />
            </Field>
          </div>
          <Field label="Environment (terisi otomatis)">
            <input className="input" value={draft.environment} maxLength={200} onChange={(e) => change({ environment: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={recording}>
              {busy || "Simpan sebagai bug"}
            </button>
            {hasContent(draft) && (
              <>
                <button type="button" className="btn-ghost" onClick={() => open(blank(user.id))}>
                  Simpan draft, mulai baru
                </button>
                <button type="button" className="btn-ghost text-red-600" onClick={() => discard(draft)}>
                  Hapus draft ini
                </button>
              </>
            )}
          </div>
        </form>
      </fieldset>
    </>
  );
}
