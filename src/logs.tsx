interface Entry {
  at: string;
  level?: string;
  message?: string;
  method?: string;
  url?: string;
  status?: number;
  ms?: number;
}

export interface Logs {
  console: Entry[];
  network: Entry[];
}

const time = (at: string) => new Date(at).toLocaleTimeString("id-ID");
export const failed = (entry: Entry) => !entry.status || entry.status >= 400;
export const consoleLine = (c: Entry) => `${time(c.at)} [${c.level}] ${c.message}`;
export const networkLine = (n: Entry) => `${time(n.at)} ${n.method} ${n.status || "gagal"} ${n.url} (${n.ms} ms)`;

export function LogList({ logs }: { logs: Logs }) {
  return (
    <div className="max-h-64 overflow-auto rounded-xl bg-ink p-3 font-mono text-xs text-white">
      {logs.console.map((c, i) => (
        <p key={`c${i}`} className={`break-all ${c.level === "error" ? "text-red-300" : c.level === "warn" ? "text-amber" : ""}`}>
          {consoleLine(c)}
        </p>
      ))}
      {logs.network.map((n, i) => (
        <p key={`n${i}`} className={`break-all ${failed(n) ? "text-red-300" : "text-sky"}`}>
          {networkLine(n)}
        </p>
      ))}
      {!logs.console.length && !logs.network.length && <p>Tidak ada log yang tertangkap.</p>}
    </div>
  );
}
