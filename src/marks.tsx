import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { MousePointer2, Pencil, Square, Trash2, Undo2 } from "lucide-react";

export interface Shape {
  type: "box" | "pen";
  points: [number, number][];
  at?: number;
}

export type Tool = Shape["type"] | "off";

// a mark on a video stays visible for this long after the moment it was drawn
const hold = 3;
export const visibleAt = (shape: Shape, time: number) => time >= (shape.at ?? 0) - 0.05 && time < (shape.at ?? 0) + hold;

export function drawShapes(context: CanvasRenderingContext2D, shapes: Shape[], width: number) {
  context.strokeStyle = "#e11d48";
  context.lineWidth = Math.max(3, width / 300);
  context.lineCap = context.lineJoin = "round";
  for (const { type, points } of shapes) {
    const [first, ...rest] = points;
    const last = rest.at(-1) ?? first;
    context.beginPath();
    if (type === "box") context.rect(first[0], first[1], last[0] - first[0], last[1] - first[1]);
    else {
      context.moveTo(...first);
      rest.forEach((point) => context.lineTo(...point));
    }
    context.stroke();
  }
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

function useDrawing(canvas: RefObject<HTMLCanvasElement | null>, tool: Tool, add: (shape: Shape) => void, at?: () => number) {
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
        shape.points = shape.type === "box" ? [shape.points[0], point(e)] : [...shape.points, point(e)];
        preview();
      },
      onPointerUp: () => {
        const shape = current.current;
        current.current = undefined;
        if (shape && shape.points.length > 1 && canvas.current) add(shape);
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
        Geser video ke momen yang salah, pilih Kotak atau Coret, lalu gambar. Tanda tampil {hold} detik dan ikut tersimpan di video.
      </p>
    </>
  );
}

// replays the recording onto a canvas and records it again with the marks on top
export async function burnVideo(blob: Blob, shapes: Shape[]) {
  const player = document.createElement("video");
  player.muted = true;
  player.src = URL.createObjectURL(blob);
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
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: "video/webm", videoBitsPerSecond: 1_500_000 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((done) => (recorder.onstop = done));
    const timer = setInterval(paint, 33);
    recorder.start(1000);
    try {
      const ended = new Promise((done) => (player.onended = done));
      await player.play();
      await ended;
    } finally {
      clearInterval(timer);
      recorder.stop();
    }
    await stopped;
    return new Blob(chunks, { type: "video/webm" });
  } finally {
    URL.revokeObjectURL(player.src);
  }
}
