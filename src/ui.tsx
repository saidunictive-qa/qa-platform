import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { releaseStatus } from "./release.ts";

export const Title = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-3xl font-semibold tracking-tight">{children}</h1>
    {action}
  </div>
);

export const ErrorText = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-red-700">
      {children}
    </p>
  ) : null;

const tones = {
  lime: "bg-lime text-ink",
  blue: "bg-blue text-white",
  sky: "bg-sky text-ink",
  amber: "bg-amber text-ink",
  dark: "bg-ink text-white",
  red: "bg-red-600 text-white",
  gray: "bg-slate-200/80 text-slate-700",
};
export type Tone = keyof typeof tones;

export const Tag = ({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>
);

export const releaseTone = { "Belum siap": "red", Berisiko: "amber", "Siap rilis": "lime" } as const;

const avatarColors = ["bg-lime", "bg-sky", "bg-amber", "bg-pink-200", "bg-violet-200"];

export const Photos = createContext<{ id: string; name: string; photo: string; byName: boolean }[]>([]);

export function Avatar({ name, id, small }: { name: string; id?: string; small?: boolean }) {
  const photo = useContext(Photos).find((p) => (id ? p.id === id : p.byName && p.name === name))?.photo;
  if (photo)
    return (
      <img
        src={`/api/photos/${photo}`}
        alt=""
        title={name}
        className={`shrink-0 rounded-xl object-cover ${small ? "size-7" : "size-10"}`}
      />
    );
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const color = avatarColors[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % avatarColors.length];
  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-xl font-bold ${color} ${small ? "size-7 text-[11px]" : "size-10 text-sm"}`}
    >
      {initials}
    </span>
  );
}

export function Segmented<V extends string>({
  value,
  options,
  onChange,
}: {
  value: V;
  options: { value: V; label: string; icon?: ReactNode }[];
  onChange: (value: V) => void;
}) {
  return (
    <div className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-white bg-white/70 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 font-medium transition ${value === o.value ? "bg-ink text-white" : "hover:bg-white"}`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  // blur first so a field being edited still saves
  const close = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    onClose();
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl bg-[#f4f7f2] p-0 text-ink backdrop:bg-ink/40"
    >
      <div className="p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-xl font-semibold break-words">{title}</h2>
          <button type="button" className="btn-ghost px-2.5!" aria-label="Tutup" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Readiness({ value, critical, major }: { value: number; critical: number; major: number }) {
  const label = releaseStatus(value, critical, major);
  const color = { "Belum siap": "bg-red-500", Berisiko: "bg-amber", "Siap rilis": "bg-emerald-600" }[label];
  return (
    <div className="min-w-40">
      <div className="mb-1 flex justify-between text-xs">
        <span>{label}</span>
        <span className="font-bold tabular-nums">{value}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200/70">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

interface FormProps {
  submit: (data: FormData) => Promise<unknown>;
  label: string;
  wide?: boolean;
  children: ReactNode;
}

export function Form({ submit, label, wide, children }: FormProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      await submit(new FormData(form));
      setError("");
      form.reset();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <ErrorText>{error}</ErrorText>
      {children}
      <button className={`btn ${wide ? "py-3!" : "justify-self-start"}`} disabled={busy}>
        {label}
      </button>
    </form>
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="grid gap-1">
    <span className="text-xs font-semibold text-slate-500">{label}</span>
    {children}
  </label>
);
