import { useState } from "react";

const localDay = (date: Date) => date.toLocaleDateString("en-CA");

export function lastDays(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (count - 1 - i));
    return date;
  });
}

const series = [
  { key: "PASS", label: "Pass", color: "#0ca30c" },
  { key: "BLOCKED", label: "Blocked", color: "#fab219" },
  { key: "FAIL", label: "Fail", color: "#d03b3b" },
] as const;

export function TrendChart({ tested }: { tested: { status: string; testedAt: string }[] }) {
  const [hover, setHover] = useState<number>();
  const days = lastDays(7).map((date) => {
    const rows = tested.filter((t) => localDay(new Date(t.testedAt)) === localDay(date));
    return { date, values: series.map((s) => rows.filter((r) => r.status === s.key).length) };
  });
  const max = Math.ceil(Math.max(4, ...days.map((d) => d.values.reduce((a, b) => a + b, 0))) / 4) * 4;
  const x = (i: number) => 30 + i * 60;
  const y = (value: number) => 140 - (value / max) * 130;

  const stack = (day: (typeof days)[number], level: number) => day.values.slice(0, level).reduce((a, b) => a + b, 0);
  const area = (level: number) => {
    const top = days.map((d, i) => `${x(i)},${y(stack(d, level + 1))}`);
    const bottom = days.map((d, i) => `${x(i)},${y(stack(d, level))}`).reverse();
    return `M${[...top, ...bottom].join("L")}Z`;
  };
  const weekday = (date: Date) => date.toLocaleDateString("id-ID", { weekday: "short" });

  const totals = series.map((_, k) => days.reduce((sum, d) => sum + d.values[k], 0));
  const totalTested = totals.reduce((a, b) => a + b, 0);
  const passRate = totalTested ? Math.round((totals[0] / totalTested) * 100) : 0;

  return (
    <div className="flex flex-1 flex-col">
      <div className="relative flex flex-1 items-center">
        <svg viewBox="0 0 410 165" className="h-full max-h-64 w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Test case yang diuji dalam 7 hari">
          {[0, max / 2, max].map((value) => (
            <g key={value}>
              <line x1="30" x2="390" y1={y(value)} y2={y(value)} stroke="#e2e6e3" />
              <text x="4" y={y(value) + 4} fontSize="10" fill="#7a847e">
                {value}
              </text>
            </g>
          ))}
          {series.map((s, level) => (
            <path key={s.key} d={area(level)} fill={s.color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          ))}
          {days.map((d, i) => (
            <g key={i}>
              <text x={x(i)} y="160" fontSize="10" textAnchor="middle" fill="#7a847e">
                {weekday(d.date)}
              </text>
              {hover === i && <line x1={x(i)} x2={x(i)} y1="8" y2="140" stroke="#2a2e33" strokeWidth="1.5" />}
              <rect
                x={x(i) - 30}
                y="0"
                width="60"
                height="145"
                fill="transparent"
                tabIndex={0}
                aria-label={`${weekday(d.date)}: ${series.map((s, k) => `${s.label} ${d.values[k]}`).join(", ")}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(undefined)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(undefined)}
              />
            </g>
          ))}
        </svg>
        {hover !== undefined && (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-xs whitespace-nowrap text-white"
            style={{ left: `${Math.min(80, Math.max(20, (x(hover) / 410) * 100))}%` }}
          >
            {series.map((s, k) => (
              <p key={s.key} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.label}: {days[hover].values[k]}
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 text-xs">
        <div className="flex flex-wrap gap-3.5">
          {series.map((s, k) => (
            <span key={s.key} className="flex items-center gap-1.5 font-medium">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label} {totals[k]}
            </span>
          ))}
        </div>
        <span className="font-semibold text-slate-500 tabular-nums">
          {totalTested} diuji · {passRate}% pass
        </span>
      </div>
    </div>
  );
}

const slots = [
  { label: "<10", from: 0 },
  { label: "10", from: 10 },
  { label: "12", from: 12 },
  { label: "14", from: 14 },
  { label: "16", from: 16 },
  { label: "18+", from: 18 },
];
const shades = ["#e9edee", "#bfdcf9", "#8fb3f0", "#5680e0", "#2f52a8"];

export function Heatmap({ timestamps }: { timestamps: string[] }) {
  const [info, setInfo] = useState("Arahkan ke kotak untuk melihat jumlah");
  const days = lastDays(14);
  const counts = slots.map(() => days.map(() => 0));
  for (const value of timestamps) {
    const date = new Date(value);
    const column = days.findIndex((d) => localDay(d) === localDay(date));
    if (column < 0) continue;
    const row = slots.reduce((found, slot, i) => (date.getHours() >= slot.from ? i : found), 0);
    counts[row][column]++;
  }
  const max = Math.max(1, ...counts.flat());
  const shade = (count: number) => shades[count ? Math.ceil((count / max) * 4) : 0];

  return (
    <>
      <div className="grid grid-cols-[2rem_repeat(14,1fr)] gap-1 text-[10px] text-slate-500">
        {slots.map((slot, row) => [
          <span key={slot.label}>{slot.label}</span>,
          ...days.map((day, column) => {
            const text = `${day.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}, jam ${slot.label}: ${counts[row][column]} aktivitas`;
            return (
              <span
                key={`${row}-${column}`}
                role="img"
                aria-label={text}
                title={text}
                onMouseEnter={() => setInfo(text)}
                className="aspect-square rounded-[5px]"
                style={{ background: shade(counts[row][column]) }}
              />
            );
          }),
        ])}
        <span />
        {days.map((day, i) => (
          <span key={i} className="text-center">
            {day.getDate()}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">{info}</p>
    </>
  );
}
