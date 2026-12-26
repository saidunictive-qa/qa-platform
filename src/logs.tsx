import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, FileCode2, FileImage, FileText, Globe, Search, Terminal, Type, Wifi } from "lucide-react";

export interface Entry {
  at: string;
  level?: string;
  message?: string;
  method?: string;
  url?: string;
  domain?: string;
  name?: string;
  type?: string;
  status?: number;
  size?: number | null;
  startMs?: number;
  ms?: number;
  offsetMs?: number;
}

export interface Logs {
  console: Entry[];
  network: Entry[];
}

type NetGroup = "all" | "fetch" | "ws" | "js" | "css" | "media" | "font" | "doc" | "other";

const NET_TABS: { value: NetGroup; label: string }[] = [
  { value: "all", label: "All" },
  { value: "fetch", label: "Fetch/XHR" },
  { value: "ws", label: "WS" },
  { value: "js", label: "JS" },
  { value: "css", label: "CSS" },
  { value: "media", label: "Media" },
  { value: "font", label: "Font" },
  { value: "doc", label: "Doc" },
  { value: "other", label: "Other" },
];

const time = (at: string) => {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toLocaleTimeString("id-ID");
};

export const failed = (entry: Entry) => !entry.status || entry.status >= 400;
export const consoleLine = (c: Entry) => `${time(c.at)} [${c.level}] ${c.message}`;
export const networkLine = (n: Entry) => `${time(n.at)} ${n.method} ${n.status || "gagal"} ${n.url} (${n.ms ?? 0} ms)`;

function parseUrlMeta(raw?: string) {
  if (!raw) return { domain: "-", name: "-" };
  try {
    const u = new URL(raw, typeof location !== "undefined" ? location.href : "http://localhost");
    const last = u.pathname.split("/").filter(Boolean).at(-1) || u.pathname || u.hostname;
    return { domain: u.hostname, name: (last + (u.search ? u.search.slice(0, 40) : "")).slice(0, 80) };
  } catch {
    return { domain: "-", name: raw.slice(0, 80) };
  }
}

function normalizeType(type?: string, url?: string): Exclude<NetGroup, "all"> {
  const low = (type || "").toLowerCase();
  if (low === "fetch" || low === "xhr" || low === "xmlhttprequest") return "fetch";
  if (low === "ws" || low === "websocket") return "ws";
  if (low === "script" || low === "js") return "js";
  if (low === "stylesheet" || low === "css") return "css";
  if (low === "media" || low === "img" || low === "video" || low === "audio") return "media";
  if (low === "font") return "font";
  if (low === "document" || low === "doc" || low === "navigation") return "doc";
  if (url) {
    const u = url.toLowerCase();
    if (/\.m?js(\?|$)/.test(u)) return "js";
    if (/\.css(\?|$)/.test(u)) return "css";
    if (/\.(png|jpe?g|gif|webp|svg|ico|mp4|webm)(\?|$)/.test(u)) return "media";
    if (/\.(woff2?|ttf|otf|eot)(\?|$)/.test(u)) return "font";
  }
  return low ? "other" : "fetch";
}

function formatSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function TypeIcon({ group }: { group: Exclude<NetGroup, "all"> }) {
  if (group === "fetch") return <ArrowLeftRight size={14} className="shrink-0 text-emerald-600" />;
  if (group === "ws") return <Wifi size={14} className="shrink-0 text-violet-600" />;
  if (group === "js" || group === "css") return <FileCode2 size={14} className="shrink-0 text-amber-600" />;
  if (group === "media") return <FileImage size={14} className="shrink-0 text-sky-600" />;
  if (group === "font") return <Type size={14} className="shrink-0 text-slate-600" />;
  if (group === "doc") return <FileText size={14} className="shrink-0 text-blue-600" />;
  return <Globe size={14} className="shrink-0 text-slate-500" />;
}

export function LogList({ logs }: { logs: Logs }) {
  const safeConsole = logs.console ?? [];
  const safeNetwork = logs.network ?? [];
  const [tab, setTab] = useState<"network" | "console">(safeNetwork.length || !safeConsole.length ? "network" : "console");
  const [query, setQuery] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [netType, setNetType] = useState<NetGroup>("all");
  const [consoleLevel, setConsoleLevel] = useState<"all" | "error" | "warn" | "info" | "log">("all");
  const [selected, setSelected] = useState<number | null>(null);

  const netErrors = useMemo(() => safeNetwork.filter(failed).length, [safeNetwork]);
  const consoleErrors = useMemo(() => safeConsole.filter((c) => c.level === "error").length, [safeConsole]);

  const enrichedNetwork = useMemo(() => {
    const firstAt = safeNetwork.length ? new Date(safeNetwork[0].at).getTime() : 0;
    return safeNetwork.map((entry, idx) => {
      const meta = parseUrlMeta(entry.url);
      const group = normalizeType(entry.type, entry.url);
      const fallbackStart = Number.isNaN(new Date(entry.at).getTime()) || Number.isNaN(firstAt)
        ? idx * 50
        : Math.max(0, new Date(entry.at).getTime() - firstAt);
      return {
        ...entry,
        domain: entry.domain || meta.domain,
        name: entry.name || meta.name,
        group,
        displayType: entry.type || (group === "fetch" ? "xhr" : group),
        startMs: typeof entry.startMs === "number" ? entry.startMs : fallbackStart,
        ms: typeof entry.ms === "number" ? entry.ms : 0,
      };
    });
  }, [safeNetwork]);

  const filteredNetwork = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedNetwork.filter((n) => {
      if (netType !== "all" && n.group !== netType) return false;
      if (errorsOnly && !failed(n)) return false;
      if (q && !`${n.name} ${n.url ?? ""} ${n.domain} ${n.method ?? ""} ${n.status ?? ""} ${n.displayType}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [enrichedNetwork, netType, errorsOnly, query]);

  const filteredConsole = useMemo(() => {
    const q = query.trim().toLowerCase();
    return safeConsole.filter((c) => {
      const lvl = (c.level || "log").toLowerCase();
      if (consoleLevel !== "all" && lvl !== consoleLevel) return false;
      if (errorsOnly && lvl !== "error" && lvl !== "warn") return false;
      if (q && !`${lvl} ${c.message ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [safeConsole, consoleLevel, errorsOnly, query]);

  const waterfallBounds = useMemo(() => {
    if (!filteredNetwork.length) return { minStart: 0, span: 1 };
    const minStart = Math.min(...filteredNetwork.map((n) => n.startMs));
    const maxEnd = Math.max(...filteredNetwork.map((n) => n.startMs + n.ms), minStart + 1);
    return { minStart, span: Math.max(1, maxEnd - minStart) };
  }, [filteredNetwork]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-ink">
      {/* Main tabs: Network / Console */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="flex gap-1" role="tablist" aria-label="Log inspector">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "network"}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "network" ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-200/70"
            }`}
            onClick={() => {
              setTab("network");
              setSelected(null);
            }}
          >
            <Globe size={14} />
            Network ({safeNetwork.length})
            {netErrors > 0 && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] leading-none text-white">{netErrors} err</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "console"}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "console" ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-200/70"
            }`}
            onClick={() => {
              setTab("console");
              setSelected(null);
            }}
          >
            <Terminal size={14} />
            Console ({safeConsole.length})
            {consoleErrors > 0 && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] leading-none text-white">{consoleErrors} err</span>
            )}
          </button>
        </div>
      </div>

      {/* Filter input & Errors only toggle */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-3 py-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter"
            aria-label="Filter log"
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs focus:outline-2 focus:outline-primary"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 whitespace-nowrap">
          <input type="checkbox" checked={errorsOnly} onChange={(e) => setErrorsOnly(e.target.checked)} />
          Errors only
        </label>
      </div>

      {tab === "network" ? (
        <>
          {/* Resource type filter pills matching Jam.dev */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-3 py-2">
            {NET_TABS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={netType === value}
                onClick={() => {
                  setNetType(value);
                  setSelected(null);
                }}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  netType === value ? "bg-ink text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Network table with Waterfall */}
          <div className="max-h-80 overflow-auto">
            {filteredNetwork.length > 0 ? (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">#</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Name</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Method</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Status</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Domain</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Type</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Size</th>
                    <th className="border-b border-slate-200 px-2.5 py-2 font-semibold">Time</th>
                    <th className="w-28 border-b border-slate-200 px-2.5 py-2 font-semibold">Waterfall</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[11px]">
                  {filteredNetwork.map((n, i) => {
                    const isBad = failed(n);
                    const isOpen = selected === i;
                    const leftPct = ((n.startMs - waterfallBounds.minStart) / waterfallBounds.span) * 100;
                    const widthPct = Math.max(2, (n.ms / waterfallBounds.span) * 100);
                    const statusClass = isBad
                      ? "text-red-700 font-semibold"
                      : n.status && n.status >= 300
                        ? "text-amber-700 font-semibold"
                        : "text-emerald-700 font-semibold";
                    return (
                      <tr
                        key={`${n.at}-${i}`}
                        onClick={() => setSelected(isOpen ? null : i)}
                        title={n.url}
                        className={`cursor-pointer border-b border-slate-100 transition ${
                          isOpen ? "bg-primary-soft/60" : isBad ? "bg-red-50/70 hover:bg-red-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-2.5 py-1.5 text-slate-400">{i + 1}</td>
                        <td className="max-w-[180px] truncate px-2.5 py-1.5 font-sans text-xs text-ink">
                          <span className="inline-flex max-w-full items-center gap-1.5">
                            <TypeIcon group={n.group} />
                            <span className="truncate">{n.name}</span>
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-slate-700">{n.method || "GET"}</td>
                        <td className={`px-2.5 py-1.5 whitespace-nowrap ${statusClass}`}>{n.status || "ERR"}</td>
                        <td className="max-w-[140px] truncate px-2.5 py-1.5 text-slate-600">{n.domain}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-slate-500">{n.displayType}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-slate-600">{formatSize(n.size)}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-slate-700">{n.ms} ms</td>
                        <td className="px-2.5 py-1.5">
                          <div className="relative h-2.5 w-24 overflow-hidden rounded bg-slate-100">
                            <div
                              className={`absolute top-0.5 bottom-0.5 min-w-[3px] rounded-sm ${isBad ? "bg-red-500" : "bg-slate-500"}`}
                              style={{ left: `${leftPct.toFixed(1)}%`, width: `${Math.min(100 - leftPct, widthPct).toFixed(1)}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="p-6 text-center text-xs text-slate-500">
                {safeNetwork.length ? "Tidak ada request yang cocok dengan filter." : "Tidak ada request network yang tertangkap."}
              </p>
            )}
          </div>

          {selected !== null && filteredNetwork[selected] && (
            <div className="border-t border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">Detail Request #{selected + 1}</span>
                <button type="button" className="cursor-pointer text-slate-500 hover:text-ink" onClick={() => setSelected(null)}>
                  Tutup
                </button>
              </div>
              <p className="mb-1 break-all font-mono text-[11px] text-slate-700">{filteredNetwork[selected].url}</p>
              <p className="text-slate-500">
                {time(filteredNetwork[selected].at)} · {filteredNetwork[selected].method} · Status{" "}
                <strong>{filteredNetwork[selected].status || "Gagal"}</strong> · {filteredNetwork[selected].displayType} ·{" "}
                {formatSize(filteredNetwork[selected].size)} · {filteredNetwork[selected].ms} ms
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-3 py-2">
            {(["all", "error", "warn", "info", "log"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={consoleLevel === lvl}
                onClick={() => setConsoleLevel(lvl)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium capitalize transition ${
                  consoleLevel === lvl ? "bg-ink text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {lvl === "all" ? "All" : lvl}
              </button>
            ))}
          </div>
          <div className="max-h-80 overflow-auto divide-y divide-slate-100 font-mono text-[11px]">
            {filteredConsole.length > 0 ? (
              filteredConsole.map((c, i) => {
                const lvl = (c.level || "log").toLowerCase();
                const rowTone =
                  lvl === "error"
                    ? "bg-red-50/70 text-red-800"
                    : lvl === "warn"
                      ? "bg-amber-50/80 text-amber-900"
                      : "bg-white text-slate-700";
                const badgeTone =
                  lvl === "error"
                    ? "bg-red-600 text-white"
                    : lvl === "warn"
                      ? "bg-amber-500 text-white"
                      : lvl === "info"
                        ? "bg-sky-600 text-white"
                        : "bg-slate-200 text-slate-700";
                return (
                  <div key={`${c.at}-${i}`} className={`flex items-start gap-2 px-3 py-2 ${rowTone}`}>
                    <span className="shrink-0 text-[10px] text-slate-400">{time(c.at)}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${badgeTone}`}>
                      {lvl}
                    </span>
                    <span className="min-w-0 break-all whitespace-pre-wrap">{c.message}</span>
                  </div>
                );
              })
            ) : (
              <p className="p-6 text-center font-sans text-xs text-slate-500">
                {safeConsole.length ? "Tidak ada log console yang cocok dengan filter." : "Tidak ada log console yang tertangkap."}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// Captures console, fetch, XHR, and resource entries live while recording in the Capture Bug page
export function useLiveLogs(active: boolean) {
  const [logs, setLogs] = useState<Logs>({ console: [], network: [] });
  const logsRef = useRef<Logs>({ console: [], network: [] });
  const startRef = useRef(0);

  const reset = () => {
    logsRef.current = { console: [], network: [] };
    setLogs({ console: [], network: [] });
  };

  useEffect(() => {
    if (!active) return;
    startRef.current = performance.now();
    logsRef.current = { console: [], network: [] };
    setLogs({ console: [], network: [] });

    let flushTimer: number | undefined;
    const schedule = () => {
      if (flushTimer !== undefined) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = undefined;
        setLogs({ console: [...logsRef.current.console], network: [...logsRef.current.network] });
      }, 250);
    };

    const pushNet = (entry: Entry) => {
      logsRef.current.network.push(entry);
      if (logsRef.current.network.length > 250) logsRef.current.network.shift();
      schedule();
    };
    const pushCon = (entry: Entry) => {
      logsRef.current.console.push(entry);
      if (logsRef.current.console.length > 200) logsRef.current.console.shift();
      schedule();
    };

    const originals = {
      log: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
    };
    (["log", "info", "warn", "error"] as const).forEach((level) => {
      console[level] = (...args: unknown[]) => {
        const message = args
          .map((a) => {
            try {
              return a instanceof Error ? a.stack || a.message : typeof a === "string" ? a : JSON.stringify(a);
            } catch {
              return String(a);
            }
          })
          .join(" ")
          .slice(0, 1000);
        pushCon({ at: new Date().toISOString(), level, message, offsetMs: Math.round(performance.now() - startRef.current) });
        originals[level](...args);
      };
    });

    const origFetch = window.fetch;
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const started = performance.now();
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const url = input instanceof Request ? input.url : String(input);
      const result = origFetch(input, init);
      result.then(
        (res) => {
          const meta = parseUrlMeta(url);
          const len = Number(res.headers?.get?.("content-length") || 0) || null;
          pushNet({
            at: new Date().toISOString(),
            method,
            url,
            domain: meta.domain,
            name: meta.name,
            type: "fetch",
            status: res.status,
            size: len,
            startMs: Math.max(0, Math.round(started - startRef.current)),
            ms: Math.max(0, Math.round(performance.now() - started)),
          });
        },
        () => {
          const meta = parseUrlMeta(url);
          pushNet({
            at: new Date().toISOString(),
            method,
            url,
            domain: meta.domain,
            name: meta.name,
            type: "fetch",
            status: 0,
            size: null,
            startMs: Math.max(0, Math.round(started - startRef.current)),
            ms: Math.max(0, Math.round(performance.now() - started)),
          });
        },
      );
      return result;
    };

    const onError = (e: ErrorEvent) => {
      if (e.message) pushCon({ at: new Date().toISOString(), level: "error", message: `${e.message} (${e.filename}:${e.lineno})`, offsetMs: Math.round(performance.now() - startRef.current) });
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      pushCon({ at: new Date().toISOString(), level: "error", message: `Unhandled rejection: ${String(e.reason)}`, offsetMs: Math.round(performance.now() - startRef.current) });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSend = XMLHttpRequest.prototype.send;
    const xhrMeta = new WeakMap<XMLHttpRequest, { method: string; url: string; started: number }>();
    XMLHttpRequest.prototype.open = function (method: string, url: string | URL, ...rest: unknown[]) {
      xhrMeta.set(this, { method: String(method).toUpperCase(), url: String(url), started: performance.now() });
      return (origXhrOpen as (...args: unknown[]) => void).apply(this, [method, url, ...rest]);
    };
    XMLHttpRequest.prototype.send = function (...args: unknown[]) {
      const info = xhrMeta.get(this);
      if (info) {
        info.started = performance.now();
        this.addEventListener("loadend", () => {
          const meta = parseUrlMeta(info.url);
          let size = Number(this.getResponseHeader?.("content-length") || 0) || null;
          if (!size) {
            try {
              if (typeof this.responseText === "string" && this.responseText.length) size = this.responseText.length;
            } catch {
              // ignore non-text responseType
            }
          }
          pushNet({
            at: new Date().toISOString(),
            method: info.method,
            url: info.url,
            domain: meta.domain,
            name: meta.name,
            type: "xhr",
            status: this.status,
            size,
            startMs: Math.max(0, Math.round(info.started - startRef.current)),
            ms: Math.max(0, Math.round(performance.now() - info.started)),
          });
        });
      }
      return (origXhrSend as (...a: unknown[]) => void).apply(this, args);
    };

    let observer: PerformanceObserver | undefined;
    if (typeof PerformanceObserver === "function") {
      try {
        observer = new PerformanceObserver((list) => {
          for (const item of list.getEntries() as PerformanceResourceTiming[]) {
            if (item.initiatorType === "fetch" || item.initiatorType === "xmlhttprequest") continue;
            const meta = parseUrlMeta(item.name);
            const size = item.transferSize || item.decodedBodySize || null;
            pushNet({
              at: new Date().toISOString(),
              method: "GET",
              url: item.name,
              domain: meta.domain,
              name: meta.name,
              type: normalizeType(item.initiatorType, item.name),
              status: (item as PerformanceResourceTiming & { responseStatus?: number }).responseStatus || 200,
              size: size && size > 0 ? size : null,
              startMs: Math.max(0, Math.round(item.startTime)),
              ms: Math.max(0, Math.round(item.duration)),
            });
          }
        });
        observer.observe({ type: "resource", buffered: true });
      } catch {
        // ignore unsupported browser observer
      }
    }

    return () => {
      if (flushTimer !== undefined) clearTimeout(flushTimer);
      console.log = originals.log;
      console.info = originals.info;
      console.warn = originals.warn;
      console.error = originals.error;
      window.fetch = origFetch;
      XMLHttpRequest.prototype.open = origXhrOpen;
      XMLHttpRequest.prototype.send = origXhrSend;
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      observer?.disconnect();
    };
  }, [active]);

  return { logs, logsRef, reset };
}
