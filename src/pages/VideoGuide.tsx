import { useEffect, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { BookOpen, Download, FileText, Play, PlayCircle, Volume2, VolumeX } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ErrorText, Title } from "../ui.tsx";
import { CHAPTERS, QaExplainerVideo, TOTAL_FRAMES, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "../video/QaExplainer.tsx";

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function getChapterByFrame(frame: number) {
  return CHAPTERS.find((c) => frame >= c.start && frame < c.start + c.duration) ?? CHAPTERS[CHAPTERS.length - 1];
}

export default function VideoGuide({ lead }: { lead: boolean }) {
  const [params, setParams] = useSearchParams();
  const section = lead && params.get("tab") === "docs" ? "docs" : "video";
  const playerRef = useRef<PlayerRef>(null);
  const [activeId, setActiveId] = useState(CHAPTERS[0].id);
  const [voiceOn, setVoiceOn] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<"integration" | "manual">("integration");
  const [docText, setDocText] = useState("");
  const [docError, setDocError] = useState("");
  const [loadingDoc, setLoadingDoc] = useState(false);

  useEffect(() => {
    if (section !== "video") return;
    const player = playerRef.current;
    if (!player) return;
    const onFrameUpdate = (e: { detail: { frame: number } }) => {
      const ch = getChapterByFrame(e.detail.frame);
      setActiveId((prev) => (prev === ch.id ? prev : ch.id));
    };
    player.addEventListener("frameupdate", onFrameUpdate);
    return () => {
      player.removeEventListener("frameupdate", onFrameUpdate);
    };
  }, [section]);

  useEffect(() => {
    if (section === "docs") window.scrollTo({ top: 0, behavior: "smooth" });
  }, [section]);

  useEffect(() => {
    if (!lead || section !== "docs") return;
    let active = true;
    setLoadingDoc(true);
    setDocError("");
    fetch(`/api/docs/${previewDoc}`, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Dokumen tidak bisa diakses");
        }
        return res.text();
      })
      .then((text) => {
        if (active) setDocText(text);
      })
      .catch((err: Error) => {
        if (active) {
          setDocText("");
          setDocError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoadingDoc(false);
      });
    return () => {
      active = false;
    };
  }, [lead, section, previewDoc]);

  const setSection = (next: "video" | "docs") => setParams({ tab: next }, { replace: true });

  const jumpTo = (id: string, startFrame: number) => {
    setActiveId(id);
    playerRef.current?.seekTo(startFrame);
    playerRef.current?.play();
  };

  return (
    <>
      <Title>{section === "docs" ? "Dokumentasi & Manual Book" : "Video Panduan"}</Title>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {lead && (
          <>
            <button
              type="button"
              className={section === "video" ? "btn" : "btn-ghost"}
              onClick={() => setSection("video")}
            >
              <PlayCircle size={17} />
              Video Panduan
            </button>
            <button
              type="button"
              className={section === "docs" ? "btn" : "btn-ghost"}
              onClick={() => setSection("docs")}
            >
              <BookOpen size={17} />
              Dokumentasi &amp; Manual Book
            </button>
          </>
        )}
        {section === "video" && (
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className={`${voiceOn ? "btn-ghost border-primary/40 text-primary" : "btn-ghost text-slate-500"} ${lead ? "ml-auto" : ""}`}
            aria-pressed={voiceOn}
          >
            {voiceOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
            {voiceOn ? "Suara narasi aktif" : "Suara narasi mati"}
          </button>
        )}
      </div>

      {section === "video" ? (
        <>
          <div className="card mb-4 overflow-hidden p-3! sm:p-4!">
            <div className="mx-auto overflow-hidden rounded-xl border border-slate-200 bg-ink shadow-sm">
              <Player
                ref={playerRef}
                component={QaExplainerVideo}
                inputProps={{ muted: !voiceOn }}
                durationInFrames={TOTAL_FRAMES}
                fps={VIDEO_FPS}
                compositionWidth={VIDEO_WIDTH}
                compositionHeight={VIDEO_HEIGHT}
                style={{ width: "100%", aspectRatio: "16 / 9" }}
                controls
                clickToPlay
                showVolumeControls
                numberOfSharedAudioTags={2}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CHAPTERS.map((chapter) => {
              const isCurrent = activeId === chapter.id;
              const seconds = Math.floor(chapter.start / VIDEO_FPS);
              const stamp = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => jumpTo(chapter.id, chapter.start)}
                  className={`card cursor-pointer text-left transition hover:bg-white ${isCurrent ? "ring-2 ring-primary" : ""}`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                      <Play size={14} className="text-primary" />
                      {chapter.label}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">{stamp}</span>
                  </div>
                  <p className="text-sm text-slate-600">{chapter.summary}</p>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={previewDoc === "integration" ? "btn" : "btn-ghost"}
              onClick={() => setPreviewDoc("integration")}
            >
              <FileText size={16} />
              INTEGRATION.md
            </button>
            <button
              type="button"
              className={previewDoc === "manual" ? "btn" : "btn-ghost"}
              onClick={() => setPreviewDoc("manual")}
            >
              <BookOpen size={16} />
              MANUAL_BOOK.md
            </button>
            <button
              type="button"
              className="btn-ghost ml-auto"
              disabled={!docText || loadingDoc}
              onClick={() =>
                downloadText(previewDoc === "integration" ? "INTEGRATION.md" : "MANUAL_BOOK.md", docText)
              }
            >
              <Download size={16} />
              Unduh file ini
            </button>
          </div>

          <ErrorText>{docError}</ErrorText>
          {loadingDoc ? (
            <p className="p-4 text-sm text-slate-500">Memuat dokumen...</p>
          ) : (
            docText && (
              <pre className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink">
                {docText}
              </pre>
            )
          )}
        </div>
      )}
    </>
  );
}
