import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bug,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FlaskConical,
  FolderKanban,
  LayoutGrid,
  Share2,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useLoad } from "./api.ts";
import { Heatmap } from "./Charts.tsx";
import { Avatar, ErrorText, Tag, type Tone } from "./ui.tsx";

export interface ActivityEntry {
  id: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  actorName: string;
  action: string;
  createdAt: string;
}

interface ActivityResponse {
  month: string;
  items: ActivityEntry[];
}

type Category = "ALL" | "TEST" | "BUG" | "CHECKLIST" | "SHARE" | "PROJECT";

const CATEGORY_META: Record<
  Exclude<Category, "ALL">,
  { label: string; tone: Tone; Icon: typeof Bug }
> = {
  BUG: { label: "Bug", tone: "red", Icon: Bug },
  TEST: { label: "Test Case", tone: "blue", Icon: FlaskConical },
  CHECKLIST: { label: "Checklist", tone: "lime", Icon: ClipboardCheck },
  SHARE: { label: "Share & File", tone: "sky", Icon: Share2 },
  PROJECT: { label: "Proyek", tone: "amber", Icon: FolderKanban },
};

function classify(action: string): Exclude<Category, "ALL"> {
  const text = action.toLowerCase();
  if (text.includes("bug") || text.includes("-bug-")) return "BUG";
  if (text.includes("diuji") || text.includes("detail") || text.includes("sit") || text.includes("uat") || text.includes("test case"))
    return "TEST";
  if (text.includes("link") || text.includes("share") || text.includes("lampiran") || text.includes("dokumen") || text.includes("upload") || text.includes("file"))
    return "SHARE";
  if (text.includes("→") || text.includes("review") || text.includes("approve") || text.includes("checklist") || text.includes("not_started"))
    return "CHECKLIST";
  return "PROJECT";
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const localDayKey = (date: Date) => date.toLocaleDateString("en-CA");
const monthKeyOf = (year: number, monthIndex: number) =>
  `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

function shiftDay(dayKey: string, delta: number) {
  const [y, m, d] = dayKey.split("-").map(Number);
  const next = new Date(y, m - 1, d + delta);
  return localDayKey(next);
}

function formatDayHeading(dayKey: string) {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function buildMonthGrid(year: number, monthIndex: number) {
  const first = new Date(year, monthIndex, 1);
  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: { key: string; day: number; inMonth: boolean }[] = [];

  for (let i = startOffset; i > 0; i--) {
    const prev = new Date(year, monthIndex, 1 - i);
    cells.push({ key: localDayKey(prev), day: prev.getDate(), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const cur = new Date(year, monthIndex, d);
    cells.push({ key: localDayKey(cur), day: d, inMonth: true });
  }
  const trailing = (7 - (cells.length % 7)) % 7;
  for (let i = 1; i <= trailing; i++) {
    const next = new Date(year, monthIndex + 1, i);
    cells.push({ key: localDayKey(next), day: next.getDate(), inMonth: false });
  }
  return cells;
}

function ActivityDayModal({
  dayKey,
  items,
  loading,
  onClose,
  onNavigateDay,
}: {
  dayKey: string;
  items: ActivityEntry[];
  loading: boolean;
  onClose: () => void;
  onNavigateDay: (delta: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [category, setCategory] = useState<Category>("ALL");
  const [projectFilter, setProjectFilter] = useState<string>("ALL");
  const [actorFilter, setActorFilter] = useState<string>("ALL");

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  useEffect(() => {
    setCategory("ALL");
    setProjectFilter("ALL");
    setActorFilter("ALL");
  }, [dayKey]);

  const enriched = useMemo(
    () => items.map((item) => ({ ...item, category: classify(item.action) })),
    [items],
  );

  const counts = useMemo(() => {
    const map: Record<Exclude<Category, "ALL">, number> = {
      BUG: 0,
      TEST: 0,
      CHECKLIST: 0,
      SHARE: 0,
      PROJECT: 0,
    };
    for (const item of enriched) map[item.category]++;
    return map;
  }, [enriched]);

  const projects = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of enriched) seen.set(item.projectId, `${item.projectCode} · ${item.projectName}`);
    return [...seen.entries()];
  }, [enriched]);

  const actors = useMemo(() => {
    return [...new Set(enriched.map((item) => item.actorName))].sort((a, b) => a.localeCompare(b));
  }, [enriched]);

  const filtered = useMemo(
    () =>
      enriched.filter(
        (item) =>
          (category === "ALL" || item.category === category) &&
          (projectFilter === "ALL" || item.projectId === projectFilter) &&
          (actorFilter === "ALL" || item.actorName === actorFilter),
      ),
    [enriched, category, projectFilter, actorFilter],
  );

  return (
    <dialog
      ref={ref}
      aria-label={`Aktivitas ${formatDayHeading(dayKey)}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(94vw,42rem)] max-h-[88dvh] overflow-hidden rounded-3xl border border-white bg-[#f4f7f2] p-0 text-ink shadow-2xl backdrop:bg-ink/45"
    >
      <div className="flex max-h-[88dvh] flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-lime text-ink">
                <CalendarDays size={16} />
              </span>
              <h3 className="text-lg font-semibold leading-tight capitalize">{formatDayHeading(dayKey)}</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {loading
                ? "Memuat aktivitas..."
                : `${items.length} aktivitas${actors.length ? ` oleh ${actors.length} anggota` : ""}${projects.length ? ` di ${projects.length} proyek` : ""}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="btn-ghost px-2.5! py-2!"
              aria-label="Hari sebelumnya"
              onClick={() => onNavigateDay(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn-ghost px-2.5! py-2!"
              aria-label="Hari berikutnya"
              onClick={() => onNavigateDay(1)}
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="btn-ghost px-2.5! py-2!"
              aria-label="Tutup popup"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4">
          {items.length > 0 && (
            <>
              {/* Category filter chips */}
              <div className="mb-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory("ALL")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    category === "ALL" ? "bg-ink text-white" : "bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Semua ({items.length})
                </button>
                {(Object.keys(CATEGORY_META) as Exclude<Category, "ALL">[])
                  .filter((k) => counts[k] > 0)
                  .map((k) => {
                    const meta = CATEGORY_META[k];
                    const active = category === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setCategory(active ? "ALL" : k)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          active ? "bg-ink text-white" : "bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <meta.Icon size={12} />
                        {meta.label} ({counts[k]})
                      </button>
                    );
                  })}
              </div>

              {/* Project & Member selectors */}
              {(projects.length > 1 || actors.length > 1) && (
                <div className="mb-4 grid gap-2 sm:grid-cols-2">
                  {projects.length > 1 && (
                    <select
                      aria-label="Filter proyek"
                      className="input py-1.5! text-xs"
                      value={projectFilter}
                      onChange={(e) => setProjectFilter(e.target.value)}
                    >
                      <option value="ALL">Semua proyek ({projects.length})</option>
                      {projects.map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  )}
                  {actors.length > 1 && (
                    <select
                      aria-label="Filter anggota"
                      className="input py-1.5! text-xs"
                      value={actorFilter}
                      onChange={(e) => setActorFilter(e.target.value)}
                    >
                      <option value="ALL">Semua anggota ({actors.length})</option>
                      {actors.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </>
          )}

          {loading ? (
            <p className="rounded-2xl bg-white/80 px-4 py-8 text-center text-sm text-slate-500">
              Sedang memuat detail aktivitas...
            </p>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-10 text-center">
              <FileText size={26} className="mx-auto mb-2 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">
                {items.length === 0
                  ? "Belum ada aktivitas pada tanggal ini."
                  : "Tidak ada aktivitas yang cocok dengan filter."}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {items.length === 0
                  ? "Gunakan tombol panah di kanan atas untuk melihat hari lain."
                  : "Reset filter kategori, proyek, atau anggota."}
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filtered.map((item) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-2xl border border-white bg-white p-3.5 shadow-sm"
                  >
                    <Avatar name={item.actorName} small />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{item.actorName}</span>
                          <Tag tone={meta.tone}>{meta.label}</Tag>
                        </div>
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                          {formatTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-snug text-slate-700 break-words">
                        {item.action}
                      </p>
                      <div className="mt-2">
                        <Link
                          to={`/projects/${item.projectId}`}
                          onClick={onClose}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-sky"
                        >
                          <FolderKanban size={11} />
                          {item.projectCode} · {item.projectName}
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}

export default function ActivityCalendar({ heatmapTimestamps }: { heatmapTimestamps: string[] }) {
  const now = new Date();
  const todayKey = localDayKey(now);
  const [mode, setMode] = useState<"calendar" | "heatmap">("calendar");
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const monthParam = monthKeyOf(cursor.year, cursor.month);
  const { data, error } = useLoad<ActivityResponse>(`/activity?month=${monthParam}`);
  const loading = data?.month !== monthParam && !error;

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

  const cells = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor.year, cursor.month]);

  const byDay = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>();
    if (data?.month !== monthParam) return map;
    for (const item of data.items) {
      const key = localDayKey(new Date(item.createdAt));
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [data, monthParam]);

  const monthTotal = useMemo(
    () =>
      cells
        .filter((c) => c.inMonth)
        .reduce((sum, c) => sum + (byDay.get(c.key)?.length ?? 0), 0),
    [cells, byDay],
  );

  const maxCount = useMemo(
    () =>
      Math.max(
        1,
        ...cells.filter((c) => c.inMonth).map((c) => byDay.get(c.key)?.length ?? 0),
      ),
    [cells, byDay],
  );

  const changeMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const navigateDay = (delta: number) => {
    if (!selectedDay) return;
    const nextKey = shiftDay(selectedDay, delta);
    const [y, m] = nextKey.split("-").map(Number);
    if (y !== cursor.year || m - 1 !== cursor.month) {
      setCursor({ year: y, month: m - 1 });
    }
    setSelectedDay(nextKey);
  };

  const cellStyle = (count: number, inMonth: boolean) => {
    if (!inMonth) return "bg-slate-100/50 text-slate-400";
    if (!count) return "bg-white/70 text-slate-700 hover:bg-slate-100";
    const level = Math.ceil((count / maxCount) * 4);
    return [
      "bg-white/70 text-slate-700 hover:bg-slate-100",
      "bg-sky/55 text-ink hover:bg-sky/80",
      "bg-sky text-ink hover:bg-[#9fc8f5]",
      "bg-blue/80 text-white hover:bg-blue",
      "bg-primary text-white hover:bg-[#2a4fa6]",
    ][level];
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl">Aktivitas tim</h2>
          {mode === "calendar" && (
            <span className="rounded-lg bg-lime px-2 py-0.5 text-[11px] font-bold text-ink tabular-nums">
              {monthTotal}
            </span>
          )}
        </div>
        <div className="inline-flex gap-0.5 rounded-xl border border-white bg-white/80 p-0.5">
          <button
            type="button"
            aria-pressed={mode === "calendar"}
            onClick={() => setMode("calendar")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              mode === "calendar" ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <CalendarDays size={13} />
            Kalender
          </button>
          <button
            type="button"
            aria-pressed={mode === "heatmap"}
            onClick={() => setMode("heatmap")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              mode === "heatmap" ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <LayoutGrid size={13} />
            Heatmap
          </button>
        </div>
      </div>

      {mode === "heatmap" ? (
        <div className="flex flex-1 flex-col justify-between">
          <Heatmap timestamps={heatmapTimestamps} />
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <ErrorText>{error}</ErrorText>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold capitalize text-ink">{monthLabel}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const t = new Date();
                  setCursor({ year: t.getFullYear(), month: t.getMonth() });
                  setSelectedDay(todayKey);
                }}
                className="cursor-pointer rounded-lg border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Hari ini
              </button>
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => changeMonth(-1)}
                className="cursor-pointer rounded-lg border border-slate-200/80 bg-white p-1 text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => changeMonth(1)}
                className="cursor-pointer rounded-lg border border-slate-200/80 bg-white p-1 text-slate-700 hover:bg-slate-50"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500">
            {WEEKDAYS.map((day) => (
              <span key={day} className="pb-0.5">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const items = byDay.get(cell.key) ?? [];
              const count = items.length;
              const isToday = cell.key === todayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedDay(cell.key)}
                  aria-label={`${formatDayHeading(cell.key)}: ${count} aktivitas`}
                  title={`${formatDayHeading(cell.key)} — ${count} aktivitas`}
                  className={`relative flex h-9 cursor-pointer flex-col items-center justify-center rounded-lg border transition ${cellStyle(count, cell.inMonth)} ${
                    isToday
                      ? "border-ink ring-1 ring-ink/30"
                      : cell.inMonth
                        ? "border-white/80"
                        : "border-transparent"
                  }`}
                >
                  <span className="text-[11px] font-semibold leading-none tabular-nums">
                    {cell.day}
                  </span>
                  {count > 0 && (
                    <span
                      className={`mt-0.5 text-[9px] font-bold leading-none tabular-nums ${
                        Math.ceil((count / maxCount) * 4) >= 3 && cell.inMonth
                          ? "text-lime"
                          : "text-primary"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500">
            <span>Klik tanggal untuk detail</span>
            <div className="flex items-center gap-1" aria-hidden="true">
              <span>Sedikit</span>
              <span className="size-2 rounded-[3px] border border-slate-200 bg-white" />
              <span className="size-2 rounded-[3px] bg-sky/55" />
              <span className="size-2 rounded-[3px] bg-sky" />
              <span className="size-2 rounded-[3px] bg-blue/80" />
              <span className="size-2 rounded-[3px] bg-primary" />
              <span>Banyak</span>
            </div>
          </div>
        </div>
      )}

      {selectedDay && (
        <ActivityDayModal
          dayKey={selectedDay}
          items={byDay.get(selectedDay) ?? []}
          loading={loading}
          onClose={() => setSelectedDay(null)}
          onNavigateDay={navigateDay}
        />
      )}
    </div>
  );
}
