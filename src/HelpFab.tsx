import { useEffect, useRef, useState } from "react";
import { BookOpen, MessagesSquare, PlayCircle, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

export default function HelpFab({ lead }: { lead: boolean }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  const items = [
    {
      label: "Video Panduan",
      desc: "Panduan cepat 5 bagian + suara",
      icon: PlayCircle,
      to: "/guide?tab=video",
      tone: "bg-lime text-ink",
    },
    ...(lead
      ? [
          {
            label: "Dokumentasi & Manual",
            desc: "Khusus QA Lead · Integrasi & Manual",
            icon: BookOpen,
            to: "/guide?tab=docs",
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
    {
      label: "Forum Diskusi",
      desc: "Tanya jawab & catatan tim",
      icon: MessagesSquare,
      to: "/forum",
      tone: "bg-sky text-ink",
    },
  ];

  return (
    <div ref={rootRef} className="fixed right-5 bottom-5 z-40 flex flex-col items-end gap-2.5 print:hidden">
      {open && (
        <div
          role="menu"
          aria-label="Pusat panduan dan forum"
          className="w-72 rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-2xl backdrop-blur"
        >
          <p className="px-3 pt-1.5 pb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Panduan &amp; Komunitas
          </p>
          <div className="grid gap-1">
            {items.map(({ label, desc, icon: Icon, to, tone }) => (
              <button
                key={label}
                type="button"
                role="menuitem"
                onClick={() => go(to)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100"
              >
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-sm font-bold text-ink">{label}</span>
                  <span className="block truncate text-xs text-slate-500">{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label={open ? "Tutup menu bantuan" : lead ? "Buka Video, Docs, dan Forum" : "Buka Video dan Forum"}
        aria-expanded={open}
        title={lead ? "Video, Docs & Forum" : "Video & Forum"}
        onClick={() => setOpen((v) => !v)}
        className="flex size-13 cursor-pointer items-center justify-center rounded-full bg-ink text-lime shadow-xl ring-4 ring-white/80 transition hover:scale-105 hover:bg-black active:scale-95"
      >
        {open ? <X size={22} /> : <BookOpen size={24} strokeWidth={2.2} />}
      </button>
    </div>
  );
}
