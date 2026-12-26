import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CircleStop,
  Download,
  Mic,
  Monitor,
  MoveUpRight,
  Pause,
  Pencil,
  PictureInPicture2,
  Play,
  Square,
  Terminal,
  Trash2,
  Undo2,
  Upload,
  Video,
  Volume2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Priority, type Project, type Severity, severityLabel, type User, useLoad } from "../api.ts";
import BugShare from "../BugShare.tsx";
import { uploadFile } from "../Documents.tsx";
import { type Draft, listDrafts, putDraft, removeDraft } from "../drafts.ts";
import { failed, LogList, useLiveLogs } from "../logs.tsx";
import { burnVideo, drawShapes, ImageMarker, pickRecorderMime, renderImage, type Shape, type Tool, useDrawing, VideoMarker } from "../marks.tsx";
import { ErrorText, Field, Tag, Title } from "../ui.tsx";

const maxSeconds = 300;
const priorityFor: Record<Severity, Priority> = { CRITICAL: "CRITICAL", MAJOR: "HIGH", MINOR: "MEDIUM", TRIVIAL: "LOW" };

function device(agent: string) {
  const browser = /Edg\/(\d+)/.exec(agent) ?? /Firefox\/(\d+)/.exec(agent) ?? /Chrome\/(\d+)/.exec(agent);
  const name = agent.includes("Edg/") ? "Edge" : agent.includes("Firefox/") ? "Firefox" : "Chrome";
  const os = /Windows|Android|iPhone|Mac OS X|Linux/.exec(agent)?.[0] ?? "";
  return [browser ? `${name} ${browser[1]}` : "", os].filter(Boolean).join(", ");
}

const hereAndNow = () => {
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
  const network = conn?.effectiveType ? conn.effectiveType.toUpperCase() : "";
  return [device(navigator.userAgent), `${screen.width}x${screen.height}`, network].filter(Boolean).join(", ");
};

const canScreenCapture = typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

const formatClock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
};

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
  const [recState, setRecState] = useState<"idle" | "recording" | "paused">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [useMic, setUseMic] = useState(true);
  const [useTabAudio, setUseTabAudio] = useState(true);
  const [liveTool, setLiveTool] = useState<Tool>("box");
  const [liveCount, setLiveCount] = useState(0);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ id: string; code: string; projectId: string }>();

  const recorder = useRef<MediaRecorder>(undefined);
  const activeStreams = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext>(undefined);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewStreamRef = useRef<MediaStream>(undefined);
  const liveActiveRef = useRef<Shape[]>([]);
  const liveHistoryRef = useRef<Shape[]>([]);
  const activeMsRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const tickTimerRef = useRef<number>(undefined);
  const pipWinRef = useRef<Window>(undefined);
  const pipStatusRef = useRef<HTMLElement>(undefined);
  const pipPauseBtnRef = useRef<HTMLButtonElement>(undefined);

  const recording = recState !== "idle";
  const { logs: liveLogs, logsRef: liveLogsRef } = useLiveLogs(recording);
  const videoUrl = useMemo(() => draft.video && URL.createObjectURL(draft.video), [draft.video]);
  useEffect(() => () => void (videoUrl && URL.revokeObjectURL(videoUrl)), [videoUrl]);

  const paintLive = () => {
    const el = liveCanvasRef.current;
    const video = previewVideoRef.current;
    if (!el || !video?.videoWidth) return;
    if (el.width !== video.videoWidth || el.height !== video.videoHeight) {
      el.width = video.videoWidth;
      el.height = video.videoHeight;
    }
    const ctx = el.getContext("2d")!;
    ctx.clearRect(0, 0, el.width, el.height);
    const list = liveCurrent.current ? [...liveActiveRef.current, liveCurrent.current] : liveActiveRef.current;
    drawShapes(ctx, list, el.width);
  };

  const { current: liveCurrent, handlers: liveHandlers } = useDrawing(
    liveCanvasRef,
    liveTool,
    (shape) => {
      liveActiveRef.current = [...liveActiveRef.current, shape];
      liveHistoryRef.current = [...liveHistoryRef.current, shape];
      setLiveCount(liveActiveRef.current.length);
      paintLive();
    },
    () => activeMsRef.current / 1000,
  );

  const undoLive = () => {
    const removed = liveActiveRef.current.pop();
    if (removed) {
      liveHistoryRef.current = liveHistoryRef.current.filter((s) => s !== removed);
      setLiveCount(liveActiveRef.current.length);
      paintLive();
    }
  };

  const clearLive = () => {
    const nowSec = activeMsRef.current / 1000;
    for (const shape of liveActiveRef.current) {
      if (shape.until === undefined) shape.until = Math.max((shape.at ?? 0) + 0.5, nowSec);
    }
    liveActiveRef.current = [];
    setLiveCount(0);
    paintLive();
  };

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

  useEffect(() => {
    if (recording && previewVideoRef.current && previewStreamRef.current) {
      previewVideoRef.current.srcObject = previewStreamRef.current;
      void previewVideoRef.current.play().catch(() => {});
    }
  }, [recording]);

  const stopTimer = () => {
    if (tickTimerRef.current !== undefined) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = undefined;
    }
    lastTickRef.current = null;
  };

  const closePip = () => {
    try {
      pipWinRef.current?.close();
    } catch {
      // ignore closed window
    }
    pipWinRef.current = undefined;
    pipStatusRef.current = undefined;
    pipPauseBtnRef.current = undefined;
  };

  useEffect(() => {
    if (pipStatusRef.current) {
      pipStatusRef.current.textContent = `${recState === "paused" ? "DIJEDA" : "REC"} ${formatClock(elapsed)} / ${formatClock(maxSeconds)}`;
      pipStatusRef.current.style.color = recState === "paused" ? "#fde68a" : "#fda4af";
    }
    if (pipPauseBtnRef.current) {
      pipPauseBtnRef.current.textContent = recState === "paused" ? "Lanjut" : "Jeda";
      pipPauseBtnRef.current.style.background = recState === "paused" ? "#d97706" : "#444a52";
    }
  }, [recState, elapsed]);

  const openFloatingPanel = async () => {
    const pip = (window as Window & { documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> } })
      .documentPictureInPicture;
    if (!pip) {
      setMessage("Browser ini belum mendukung Panel Mengambang. Gunakan ekstensi QA Capture (v1.4.0) untuk toolbar melayang di semua tab.");
      return;
    }
    try {
      closePip();
      const win = await pip.requestWindow({ width: 350, height: 92 });
      pipWinRef.current = win;
      const doc = win.document;
      doc.body.style.cssText =
        "margin:0;padding:12px;background:#2a2e33;color:#fff;font:600 13px system-ui,sans-serif;display:flex;align-items:center;gap:8px;justify-content:space-between;";
      const status = doc.createElement("span");
      status.style.cssText = "color:#fda4af;white-space:nowrap;font-variant-numeric:tabular-nums;";
      status.textContent = `${recState === "paused" ? "DIJEDA" : "REC"} ${formatClock(elapsed)} / ${formatClock(maxSeconds)}`;
      pipStatusRef.current = status;

      const actions = doc.createElement("div");
      actions.style.cssText = "display:flex;gap:6px;";
      const makeBtn = (label: string, bg: string, onClick: () => void) => {
        const b = doc.createElement("button");
        b.textContent = label;
        b.style.cssText = `border:0;border-radius:8px;padding:7px 10px;background:${bg};color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap;`;
        b.onclick = onClick;
        return b;
      };
      const pauseBtn = makeBtn(recState === "paused" ? "Lanjut" : "Jeda", recState === "paused" ? "#d97706" : "#444a52", () =>
        pauseOrResume(),
      );
      pipPauseBtnRef.current = pauseBtn;
      const stopBtn = makeBtn("Stop", "#e11d48", () => stopRecording());
      const focusBtn = makeBtn("Tandai", "#3560c4", () => window.focus());
      actions.append(pauseBtn, focusBtn, stopBtn);
      doc.body.append(status, actions);
      win.addEventListener("pagehide", () => {
        pipWinRef.current = undefined;
        pipStatusRef.current = undefined;
        pipPauseBtnRef.current = undefined;
      });
    } catch {
      setMessage("Panel Mengambang gagal dibuka di browser ini.");
    }
  };

  const cleanupStreams = () => {
    stopTimer();
    closePip();
    for (const s of activeStreams.current) s.getTracks().forEach((t) => t.stop());
    activeStreams.current = [];
    previewStreamRef.current = undefined;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = undefined;
  };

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
      const patch: Partial<Draft> = { environment: `${captured?.url ?? url ?? ""} | ${device(agent ?? "")}, ${viewport ?? ""}`.slice(0, 200) };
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
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      cleanupStreams();
    };
  }, []);

  const startActiveTimer = () => {
    stopTimer();
    lastTickRef.current = Date.now();
    tickTimerRef.current = window.setInterval(() => {
      const now = Date.now();
      if (lastTickRef.current !== null) {
        activeMsRef.current += now - lastTickRef.current;
        lastTickRef.current = now;
      }
      const seconds = activeMsRef.current / 1000;
      setElapsed(seconds);
      if (seconds >= maxSeconds && recorder.current && recorder.current.state !== "inactive") {
        recorder.current.stop();
      }
    }, 200);
  };

  const pauseOrResume = () => {
    const media = recorder.current;
    if (!media || media.state === "inactive") return;
    if (media.state === "recording") {
      media.pause();
      stopTimer();
      setRecState("paused");
    } else if (media.state === "paused") {
      media.resume();
      startActiveTimer();
      setRecState("recording");
    }
  };

  const stopRecording = () => {
    const media = recorder.current;
    if (media && media.state !== "inactive") media.stop();
  };

  const share = (audio = false) => navigator.mediaDevices.getDisplayMedia({ video: true, audio });

  const screenshot = async () => {
    try {
      const stream = await share(false);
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
      const displayStream = await share(useTabAudio);
      activeStreams.current = [displayStream];
      previewStreamRef.current = displayStream;

      let micStream: MediaStream | undefined;
      let micNotice = "";
      if (useMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          activeStreams.current.push(micStream);
        } catch {
          micNotice = "Mikrofon tidak diizinkan, rekaman berjalan tanpa suara mikrofon.";
        }
      }

      const audioTracksToMix: MediaStream[] = [];
      if (displayStream.getAudioTracks().length) audioTracksToMix.push(displayStream);
      if (micStream?.getAudioTracks().length) audioTracksToMix.push(micStream);

      const finalStream = new MediaStream(displayStream.getVideoTracks());
      let hasAudio = false;
      if (audioTracksToMix.length === 1) {
        audioTracksToMix[0].getAudioTracks().forEach((t) => finalStream.addTrack(t));
        hasAudio = true;
      } else if (audioTracksToMix.length > 1) {
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const dest = audioCtx.createMediaStreamDestination();
        for (const s of audioTracksToMix) {
          audioCtx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(dest);
        }
        dest.stream.getAudioTracks().forEach((t) => finalStream.addTrack(t));
        hasAudio = true;
      }

      liveActiveRef.current = [];
      liveHistoryRef.current = [];
      activeMsRef.current = 0;
      setLiveCount(0);
      setElapsed(0);

      const mimeType = pickRecorderMime(hasAudio);
      const options: MediaRecorderOptions = { videoBitsPerSecond: 600_000, ...(mimeType ? { mimeType } : {}) };
      const chunks: Blob[] = [];
      const media = new MediaRecorder(finalStream, options);

      media.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      media.onstop = () => {
        const endSec = activeMsRef.current / 1000;
        const recordedMarks = liveHistoryRef.current.map((s) =>
          s.until === undefined ? { ...s, until: Math.max((s.at ?? 0) + 0.5, endSec) } : s,
        );
        cleanupStreams();
        liveActiveRef.current = [];
        liveHistoryRef.current = [];
        setLiveCount(0);
        setElapsed(0);
        setRecState("idle");
        recorder.current = undefined;
        const capturedLogs = {
          console: [...liveLogsRef.current.console],
          network: [...liveLogsRef.current.network],
        };
        add({
          video: new Blob(chunks, { type: "video/webm" }),
          videoMarks: recordedMarks,
          logs: capturedLogs,
        });
        if (micNotice) setMessage(micNotice);
      };
      // the browser's own "stop sharing" button ends the recording too
      displayStream.getVideoTracks()[0].onended = () => media.state !== "inactive" && media.stop();
      media.start(1000);
      recorder.current = media;
      setRecState("recording");
      setMessage(micNotice);
      startActiveTimer();
    } catch {
      cleanupStreams();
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
        !videoMarks.length && video.type.includes("mp4") ? "rekaman.mp4" : "rekaman.webm",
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
          <div className="flex flex-wrap items-center gap-2">
            {canScreenCapture && (
              <button type="button" className="btn" onClick={screenshot} disabled={recording}>
                <Camera size={17} />
                Screenshot layar
              </button>
            )}
            {canScreenCapture &&
              (recording ? (
                <>
                  <button type="button" className="btn-ghost" onClick={pauseOrResume}>
                    {recState === "paused" ? <Play size={17} /> : <Pause size={17} />}
                    {recState === "paused" ? "Lanjut" : "Jeda"}
                  </button>
                  <button type="button" className="btn bg-red-600!" onClick={stopRecording}>
                    <CircleStop size={17} />
                    Stop rekam
                  </button>
                  <button type="button" className="btn-ghost" onClick={openFloatingPanel} title="Buka kontrol mengambang di atas semua tab">
                    <PictureInPicture2 size={17} />
                    Panel Mengambang
                  </button>
                  <span className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${recState === "paused" ? "bg-amber/30 text-ink" : "bg-red-50 text-red-700"}`}>
                    <span className={`size-2.5 rounded-full ${recState === "paused" ? "bg-amber-600" : "animate-pulse bg-red-600"}`} />
                    {recState === "paused" ? "Dijeda" : "Merekam"} {formatClock(elapsed)} / {formatClock(maxSeconds)}
                  </span>
                </>
              ) : (
                <button type="button" className="btn" onClick={record}>
                  <Video size={17} />
                  Rekam layar
                </button>
              ))}
            <label className="btn-ghost">
              <Monitor size={17} />
              Pilih gambar
              <input
                type="file"
                accept="image/png,image/jpeg,image/*"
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
            <label className="btn-ghost">
              <Upload size={17} />
              Impor video HP
              <input
                type="file"
                accept="video/webm,video/mp4,video/quicktime,video/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  add({ video: file, videoMarks: [] });
                  e.target.value = "";
                }}
              />
            </label>
            <a href="/api/extension/download" download className="btn-ghost hidden sm:inline-flex">
              <Download size={17} />
              Download Ekstensi (.zip)
            </a>
          </div>

          {canScreenCapture && (
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <label className={`flex items-center gap-2 ${recording ? "opacity-60" : "cursor-pointer"}`}>
                <input type="checkbox" checked={useMic} disabled={recording} onChange={(e) => setUseMic(e.target.checked)} />
                <Mic size={15} className="text-slate-500" />
                Rekam suara mikrofon
              </label>
              <label className={`flex items-center gap-2 ${recording ? "opacity-60" : "cursor-pointer"}`}>
                <input type="checkbox" checked={useTabAudio} disabled={recording} onChange={(e) => setUseTabAudio(e.target.checked)} />
                <Volume2 size={15} className="text-slate-500" />
                Rekam suara tab / sistem
              </label>
            </div>
          )}

          <p className="mt-2 text-sm text-slate-500">
            {canScreenCapture
              ? `Rekaman maksimal ${Math.round(maxSeconds / 60)} menit aktif (bisa dijeda & dilanjutkan) dengan alat Kotak, Panah, dan Coret. `
              : "Di HP, rekam layar aplikasi target pakai perekam bawaan HP lalu ketuk Impor video HP untuk menandai Kotak/Panah/Coret dan kirim ke WhatsApp. "}
            Browser HP tidak mengizinkan perekaman latar belakang di atas aplikasi lain.
          </p>
        </div>

        {recording && (
          <div className="card mb-4 border-red-200 bg-white">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">Tandai langsung saat merekam</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { value: "box", label: "Kotak", icon: Square },
                    { value: "arrow", label: "Panah", icon: MoveUpRight },
                    { value: "pen", label: "Coret", icon: Pencil },
                  ] as const
                ).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={liveTool === value}
                    className={liveTool === value ? "btn bg-red-600!" : "btn-ghost"}
                    onClick={() => setLiveTool(value)}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
                <button type="button" className="btn-ghost" disabled={!liveCount} onClick={undoLive}>
                  <Undo2 size={16} />
                  Urungkan
                </button>
                <button type="button" className="btn-ghost" disabled={!liveCount} onClick={clearLive}>
                  <Trash2 size={16} />
                  Hapus
                </button>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-ink">
              <video
                ref={previewVideoRef}
                autoPlay
                muted
                playsInline
                className="block w-full"
                onLoadedMetadata={paintLive}
              />
              <canvas
                ref={liveCanvasRef}
                aria-label="Preview rekaman, tarik untuk kotak, panah, atau coret"
                className="absolute inset-0 size-full cursor-crosshair touch-none"
                {...liveHandlers(paintLive)}
              />
            </div>
            <p className="mt-2 mb-4 text-xs text-slate-500">
              Kotak, panah, dan coretan yang digambar di sini otomatis mengikuti waktu rekaman dan ikut tersimpan ke video (suara tetap dipertahankan).
            </p>
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Terminal size={16} />
                Network &amp; Console (Live)
              </p>
              <LogList logs={liveLogs} />
              <p className="mt-1.5 text-xs text-slate-500">
                Log di sini mencatat tab QA Platform ini. Untuk menggambar langsung &amp; menangkap Network/Console dari <strong>tab aplikasi lain</strong> (1 tab atau semua tab), gunakan ekstensi QA Capture (v1.4.0).
              </p>
            </div>
          </div>
        )}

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
