import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { MousePointer2, MoveUpRight, Pencil, Square, Trash2, Undo2 } from "lucide-react";

export interface Shape {
  type: "box" | "pen" | "arrow";
  points: [number, number][];
  at?: number;
  until?: number;
}

export type Tool = Shape["type"] | "off";

// a mark on a video stays visible for this long after the moment it was drawn unless given an explicit end time
const hold = 3;
export const visibleAt = (shape: Shape, time: number) =>
  time >= (shape.at ?? 0) - 0.05 && time < (shape.until ?? (shape.at ?? 0) + hold);

export function drawShapes(context: CanvasRenderingContext2D, shapes: Shape[], width: number) {
  context.strokeStyle = "#e11d48";
  context.fillStyle = "#e11d48";
  context.lineWidth = Math.max(3, width / 300);
  context.lineCap = context.lineJoin = "round";
  const head = Math.max(14, context.lineWidth * 4.5);
  for (const { type, points } of shapes) {
    if (!points.length) continue;
    const [first, ...rest] = points;
    const last = rest.at(-1) ?? first;
    context.beginPath();
    if (type === "box") {
      context.rect(first[0], first[1], last[0] - first[0], last[1] - first[1]);
      context.stroke();
    } else if (type === "arrow") {
      const dx = last[0] - first[0];
      const dy = last[1] - first[1];
      const angle = Math.atan2(dy, dx);
      context.moveTo(first[0], first[1]);
      context.lineTo(last[0], last[1]);
      context.stroke();
      if (Math.hypot(dx, dy) > 4) {
        context.beginPath();
        context.moveTo(last[0], last[1]);
        context.lineTo(last[0] - head * Math.cos(angle - Math.PI / 6), last[1] - head * Math.sin(angle - Math.PI / 6));
        context.lineTo(last[0] - head * Math.cos(angle + Math.PI / 6), last[1] - head * Math.sin(angle + Math.PI / 6));
        context.closePath();
        context.fill();
      }
    } else {
      context.moveTo(...first);
      rest.forEach((point) => context.lineTo(...point));
      context.stroke();
    }
  }
}

export function pickRecorderMime(withAudio: boolean) {
  const candidates = withAudio
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function MarkTools({
  tool,
  setTool,
  shapes,
  change,
  playable,
}: {
  tool: Tool;
  setTool: (tool: Tool) => void;
  shapes: Shape[];
  change: (shapes: Shape[]) => void;
  playable?: boolean;
}) {
  const tools = [
    ...(playable ? [{ value: "off" as const, label: "Putar", icon: MousePointer2 }] : []),
    { value: "box" as const, label: "Kotak", icon: Square },
    { value: "arrow" as const, label: "Panah", icon: MoveUpRight },
    { value: "pen" as const, label: "Coret", icon: Pencil },
  ];
  return (
    <div className="mb-2 flex flex-wrap gap-2">
      {tools.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={tool === value}
          className={tool === value ? "btn bg-red-600!" : "btn-ghost"}
          onClick={() => setTool(value)}
        >
          <Icon size={16} />
          {label}
        </button>
      ))}
      <button type="button" className="btn-ghost" disabled={!shapes.length} onClick={() => change(shapes.slice(0, -1))}>
        <Undo2 size={16} />
        Urungkan
      </button>
      <button type="button" className="btn-ghost" disabled={!shapes.length} onClick={() => change([])}>
        <Trash2 size={16} />
        Hapus coretan
      </button>
    </div>
  );
}

export function useDrawing(canvas: RefObject<HTMLCanvasElement | null>, tool: Tool, add: (shape: Shape) => void, at?: () => number) {
  const current = useRef<Shape>(undefined);
  const point = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = e.currentTarget.width / rect.width;
    return [(e.clientX - rect.left) * scale, (e.clientY - rect.top) * scale];
  };
  return {
    current,
    handlers: (preview: () => void) => ({
      onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
        if (tool === "off") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        current.current = { type: tool, points: [point(e)], at: at?.() };
      },
      onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
        const shape = current.current;
        if (!shape) return;
        shape.points = shape.type === "box" || shape.type === "arrow" ? [shape.points[0], point(e)] : [...shape.points, point(e)];
        preview();
      },
      onPointerUp: () => {
        const shape = current.current;
        current.current = undefined;
        if (shape && shape.points.length > 1 && canvas.current) add(shape);
        preview();
      },
    }),
  };
}

export function ImageMarker({ image, shapes, change }: { image: string; shapes: Shape[]; change: (shapes: Shape[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [picture, setPicture] = useState<HTMLImageElement>();
  const [tool, setTool] = useState<Tool>("box");
  const { current, handlers } = useDrawing(canvas, tool, (shape) => change([...shapes, shape]));

  useEffect(() => {
    const img = new Image();
    img.onload = () => setPicture(img);
    img.src = image;
  }, [image]);

  const paint = () => {
    const el = canvas.current;
    if (!el || !picture) return;
    if (el.width !== picture.width || el.height !== picture.height) {
      el.width = picture.width;
      el.height = picture.height;
    }
    const context = el.getContext("2d")!;
    context.drawImage(picture, 0, 0);
    drawShapes(context, current.current ? [...shapes, current.current] : shapes, el.width);
  };
  useEffect(paint, [picture, shapes]);

  return (
    <>
      <MarkTools tool={tool} setTool={setTool} shapes={shapes} change={change} />
      <canvas
        ref={canvas}
        aria-label="Screenshot, tarik untuk menandai"
        className="w-full cursor-crosshair touch-none rounded-xl border border-slate-200"
        {...handlers(paint)}
      />
    </>
  );
}

export function renderImage(image: string, shapes: Shape[]) {
  return new Promise<Blob>((done, fail) => {
    const img = new Image();
    img.onerror = () => fail(new Error("Gambar tidak bisa dibaca"));
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(img, 0, 0);
      drawShapes(context, shapes, canvas.width);
      canvas.toBlob((blob) => done(blob!), "image/jpeg", 0.9);
    };
    img.src = image;
  });
}

export function VideoMarker({ src, shapes, change }: { src: string; shapes: Shape[]; change: (shapes: Shape[]) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("off");
  const { current, handlers } = useDrawing(
    canvas,
    tool,
    (shape) => change([...shapes, shape]),
    () => video.current!.currentTime,
  );

  const paint = () => {
    const el = canvas.current;
    const player = video.current;
    if (!el || !player?.videoWidth) return;
    if (el.width !== player.videoWidth || el.height !== player.videoHeight) {
      el.width = player.videoWidth;
      el.height = player.videoHeight;
    }
    const context = el.getContext("2d")!;
    context.clearRect(0, 0, el.width, el.height);
    const shown = shapes.filter((s) => visibleAt(s, player.currentTime));
    drawShapes(context, current.current ? [...shown, current.current] : shown, el.width);
  };
  useEffect(paint, [shapes]);

  const choose = (next: Tool) => {
    if (next !== "off") video.current?.pause();
    setTool(next);
  };

  // recorded webm has no duration until the player has seeked past the end once
  const fixDuration = () => {
    const player = video.current!;
    if (player.duration !== Infinity) return;
    player.addEventListener("durationchange", () => (player.currentTime = 0), { once: true });
    player.currentTime = 1e9;
  };

  return (
    <>
      <MarkTools tool={tool} setTool={choose} shapes={shapes} change={change} playable />
      <div className="relative">
        <video
          ref={video}
          src={src}
          controls
          className="block w-full rounded-xl"
          onLoadedMetadata={fixDuration}
          onLoadedData={paint}
          onTimeUpdate={paint}
          onSeeked={paint}
          onPlay={() => setTool("off")}
        />
        <canvas
          ref={canvas}
          aria-label="Rekaman, tarik untuk menandai"
          className={`absolute inset-0 size-full touch-none ${tool === "off" ? "pointer-events-none" : "cursor-crosshair"}`}
          {...handlers(paint)}
        />
      </div>
      <p className="mt-2 text-sm text-slate-500">
        Geser video ke momen yang salah, pilih Kotak, Panah, atau Coret, lalu gambar. Tanda tampil {hold} detik (atau selama tanda aktif saat direkam) dan ikut tersimpan di video.
      </p>
    </>
  );
}

// replays the recording onto a canvas and records it again with the marks and original audio preserved
export async function burnVideo(blob: Blob, shapes: Shape[]) {
  const player = document.createElement("video");
  player.playsInline = true;
  player.src = URL.createObjectURL(blob);
  let audioCtx: AudioContext | undefined;
  try {
    await new Promise<void>((done, fail) => {
      player.onloadeddata = () => done();
      player.onerror = () => fail(new Error("Rekaman tidak bisa dibaca"));
    });
    const canvas = document.createElement("canvas");
    canvas.width = player.videoWidth;
    canvas.height = player.videoHeight;
    const context = canvas.getContext("2d")!;
    const paint = () => {
      context.drawImage(player, 0, 0);
      drawShapes(context, shapes.filter((s) => visibleAt(s, player.currentTime)), canvas.width);
    };
    paint();

    const stream = canvas.captureStream(30);
    let hasAudio = false;
    try {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaElementSource(player);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      // Do not connect to audioCtx.destination so the audio is preserved silently without speaker echo
      const audioTracks = dest.stream.getAudioTracks();
      if (audioTracks.length) {
        audioTracks.forEach((t) => stream.addTrack(t));
        hasAudio = true;
      }
      await audioCtx.resume();
    } catch {
      player.muted = true;
    }

    const mimeType = pickRecorderMime(hasAudio);
    const options: MediaRecorderOptions = { videoBitsPerSecond: 600_000, ...(mimeType ? { mimeType } : {}) };
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, options);
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((done) => (recorder.onstop = done));
    const timer = setInterval(paint, 33);
    recorder.start(1000);
    try {
      const ended = new Promise((done) => (player.onended = done));
      await player.play();
      await ended;
    } finally {
      clearInterval(timer);
      if (recorder.state !== "inactive") recorder.stop();
    }
    await stopped;
    return new Blob(chunks, { type: "video/webm" });
  } finally {
    await audioCtx?.close().catch(() => {});
    URL.revokeObjectURL(player.src);
  }
}
