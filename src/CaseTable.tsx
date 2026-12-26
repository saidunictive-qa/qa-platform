import { type CaseStatus, caseStatusLabel, priorityLabel, type TestCase } from "./api.ts";

interface Props {
  cases: TestCase[];
  mode: "all" | "result" | "view";
  save: (item: TestCase, changes: Partial<TestCase>) => void;
  remove?: (item: TestCase) => void;
  onBug?: (item: TestCase) => void;
}

const details = [
  ["module", "Modul"],
  ["scenario", "Skenario"],
  ["preconditions", "Prasyarat"],
  ["steps", "Langkah"],
  ["testData", "Data uji"],
  ["expected", "Hasil harapan"],
] as const;

const color: Record<CaseStatus, string> = { NOT_RUN: "", PASS: "bg-emerald-50", FAIL: "bg-red-50", BLOCKED: "bg-amber-50" };

export default function CaseTable({ cases, mode, save, remove, onBug }: Props) {
  const text = (item: TestCase, field: keyof TestCase, label: string, rows = 3) => (
    <textarea
      aria-label={`${label} ${item.code}`}
      className="input"
      rows={rows}
      key={String(item[field])}
      defaultValue={String(item[field])}
      onBlur={(e) => e.target.value !== item[field] && save(item, { [field]: e.target.value })}
    />
  );

  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[900px] table-fixed">
        <thead>
          <tr>
            <th className="w-[30%]">Skenario</th>
            <th className="w-[20%]">Hasil harapan</th>
            <th className="w-[22%]">Hasil aktual</th>
            <th className="w-[11%]">Status</th>
            <th className="w-[17%]">Catatan</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((item) => (
            <tr key={item.id} className="align-top">
              <td className="align-top! break-words">
                <p className="text-xs text-slate-400">
                  {item.code} · {priorityLabel[item.priority]}
                </p>
                <p className="font-medium">{item.scenario}</p>
                {!!item.bugs?.length && <p className="text-xs text-red-600">{item.bugs.map((b) => b.code).join(", ")}</p>}
                {onBug && item.status === "FAIL" && (
                  <button className="btn-ghost mt-1 text-xs text-red-600" onClick={() => onBug(item)}>
                    Buat bug
                  </button>
                )}
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-primary">{mode === "all" ? "Detail dan ubah" : "Detail"}</summary>
                  <div className="mt-2 grid gap-2">
                    {mode === "all"
                      ? details.map(([field, label]) => (
                          <label key={field} className="grid gap-1 text-xs text-slate-500">
                            {label}
                            {text(item, field, label, 2)}
                          </label>
                        ))
                      : (["preconditions", "steps", "testData"] as const).map((field) => (
                          <div key={field}>
                            <p className="text-xs text-slate-500">{details.find(([f]) => f === field)![1]}</p>
                            <p className="whitespace-pre-wrap">{item[field] || "-"}</p>
                          </div>
                        ))}
                    {mode === "all" && (
                      <label className="grid gap-1 text-xs text-slate-500">
                        Prioritas
                        <select
                          className="input"
                          value={item.priority}
                          onChange={(e) => save(item, { priority: e.target.value as TestCase["priority"] })}
                        >
                          {Object.entries(priorityLabel).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {remove && (
                      <button className="btn-ghost justify-self-start text-red-600" onClick={() => remove(item)}>
                        Hapus
                      </button>
                    )}
                  </div>
                </details>
              </td>
              <td className="align-top! whitespace-pre-wrap break-words">{item.expected}</td>
              <td className="align-top! whitespace-pre-wrap break-words">
                {mode === "view" ? item.actual : text(item, "actual", "Hasil aktual")}
              </td>
              <td className={`align-top! ${color[item.status]}`}>
                {mode === "view" ? (
                  caseStatusLabel[item.status]
                ) : (
                  <select
                    aria-label={`Status ${item.code}`}
                    className="input"
                    value={item.status}
                    onChange={(e) => save(item, { status: e.target.value as CaseStatus })}
                  >
                    {Object.entries(caseStatusLabel).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </td>
              <td className="align-top! whitespace-pre-wrap break-words">
                {mode === "view" ? item.notes : text(item, "notes", "Catatan")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CaseStats({ cases }: { cases: TestCase[] }) {
  const count = (status: CaseStatus) => cases.filter((c) => c.status === status).length;
  const run = cases.length - count("NOT_RUN");
  return (
    <p className="mb-3 text-slate-500">
      {cases.length} test case · dijalankan {run} · Pass {count("PASS")} · Fail {count("FAIL")} · Blocked {count("BLOCKED")}
      {run > 0 && ` · pass rate ${Math.floor((100 * count("PASS")) / run)}%`}
    </p>
  );
}
