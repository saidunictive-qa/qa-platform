// keeps the last console and network entries in page memory, nothing leaves until capture is clicked
(() => {
  if (window.__qaCapture) return;
  const logs = { console: [], network: [] };
  const originStart = performance.now();
  const secret = /token|password|passwd|secret|key|auth|session|code|signature/i;

  const push = (list, entry, max = 200) => {
    list.push({ at: new Date().toISOString(), ...entry });
    if (list.length > max) list.shift();
  };
  const mask = (value) =>
    value
      .replace(/(bearer\s+)[\w.~+/=-]+/gi, "$1***")
      .replace(/((?:token|password|passwd|secret|api[_-]?key)["']?\s*[:=]\s*["']?)[^"'\s,&}]+/gi, "$1***");
  const text = (value) => {
    try {
      const raw = value instanceof Error ? value.stack || value.message : typeof value === "string" ? value : JSON.stringify(value);
      return String(raw);
    } catch {
      return String(value);
    }
  };
  const clean = (value) => {
    try {
      const url = new URL(value, location.href);
      for (const key of [...url.searchParams.keys()]) if (secret.test(key)) url.searchParams.set(key, "***");
      url.username = url.password = url.hash = "";
      return url.href.slice(0, 500);
    } catch {
      return String(value).slice(0, 500);
    }
  };
  const parseMeta = (rawUrl) => {
    try {
      const u = new URL(rawUrl, location.href);
      const parts = u.pathname.split("/").filter(Boolean);
      const name = (parts.at(-1) || u.pathname || u.hostname) + (u.search ? u.search.slice(0, 40) : "");
      return { domain: u.hostname, name: name.slice(0, 80) };
    } catch {
      return { domain: "", name: String(rawUrl).slice(0, 80) };
    }
  };

  const say = (level, parts) =>
    push(logs.console, {
      level,
      offsetMs: Math.round(performance.now() - originStart),
      message: mask(parts.map(text).join(" ")).slice(0, 1000),
    });

  for (const level of ["log", "info", "warn", "error"]) {
    const original = console[level];
    console[level] = function (...args) {
      say(level, args);
      return original.apply(this, args);
    };
  }
  addEventListener("error", (e) => e.message && say("error", [`${e.message} (${clean(e.filename)}:${e.lineno})`]));
  addEventListener("unhandledrejection", (e) => say("error", ["Unhandled rejection:", e.reason]));

  const request = (method, rawUrl, status, started, type = "fetch", size = null) => {
    const url = clean(rawUrl);
    const { domain, name } = parseMeta(url);
    push(
      logs.network,
      {
        method: String(method || "GET").toUpperCase(),
        url,
        domain,
        name,
        type,
        status: Number.isFinite(status) ? status : 0,
        size: typeof size === "number" && size > 0 ? size : null,
        startMs: Math.max(0, Math.round(started - originStart)),
        ms: Math.max(0, Math.round(performance.now() - started)),
      },
      300,
    );
  };

  // Capture fetch requests with status, duration, and approximate payload size
  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const started = performance.now();
    const method = init?.method || input?.method || "GET";
    const url = input?.url || String(input);
    const result = originalFetch.apply(this, arguments);
    result.then(
      (response) => {
        const len = Number(response.headers?.get?.("content-length") || 0);
        request(method, url, response.status, started, "fetch", len || null);
      },
      () => request(method, url, 0, started, "fetch", null),
    );
    return result;
  };

  // Capture XMLHttpRequest with response size
  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__qa = { method, url };
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    const started = performance.now();
    this.addEventListener("loadend", () => {
      if (!this.__qa) return;
      let size = Number(this.getResponseHeader?.("content-length") || 0) || null;
      if (!size) {
        try {
          if (typeof this.responseText === "string" && this.responseText.length) size = this.responseText.length;
          else if (this.response?.byteLength) size = this.response.byteLength;
          else if (this.response?.size) size = this.response.size;
        } catch {
          // ignore non-text responseType access
        }
      }
      request(this.__qa.method, this.__qa.url, this.status, started, "xhr", size);
    });
    return send.apply(this, arguments);
  };

  // Capture WebSocket connections
  const OriginalWS = window.WebSocket;
  if (typeof OriginalWS === "function") {
    function WrappedWebSocket(url, protocols) {
      const started = performance.now();
      const ws = protocols !== undefined ? new OriginalWS(url, protocols) : new OriginalWS(url);
      let recorded = false;
      ws.addEventListener("open", () => {
        if (recorded) return;
        recorded = true;
        request("WS", String(url), 101, started, "ws", null);
      });
      ws.addEventListener("error", () => {
        if (recorded) return;
        recorded = true;
        request("WS", String(url), 0, started, "ws", null);
      });
      return ws;
    }
    WrappedWebSocket.prototype = OriginalWS.prototype;
    WrappedWebSocket.CONNECTING = OriginalWS.CONNECTING;
    WrappedWebSocket.OPEN = OriginalWS.OPEN;
    WrappedWebSocket.CLOSING = OriginalWS.CLOSING;
    WrappedWebSocket.CLOSED = OriginalWS.CLOSED;
    window.WebSocket = WrappedWebSocket;
  }

  // Capture static resources (JS, CSS, Media, Font, Doc, Other) via PerformanceObserver
  const mapResourceType = (initiator, url) => {
    const low = String(url).toLowerCase();
    if (initiator === "script" || /\.m?js(\?|$)/.test(low)) return "script";
    if (initiator === "link" && /\.css(\?|$)/.test(low)) return "stylesheet";
    if (initiator === "css" || /\.css(\?|$)/.test(low)) return "stylesheet";
    if (initiator === "img" || initiator === "video" || initiator === "audio" || /\.(png|jpe?g|gif|webp|svg|ico|mp4|webm)(\?|$)/.test(low))
      return "media";
    if (initiator === "font" || /\.(woff2?|ttf|otf|eot)(\?|$)/.test(low)) return "font";
    if (initiator === "navigation" || initiator === "iframe") return "document";
    return "other";
  };

  if (typeof PerformanceObserver === "function") {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.initiatorType === "fetch" || entry.initiatorType === "xmlhttprequest") continue;
          const url = clean(entry.name);
          const { domain, name } = parseMeta(url);
          const size = entry.transferSize || entry.decodedBodySize || null;
          push(
            logs.network,
            {
              method: "GET",
              url,
              domain,
              name,
              type: mapResourceType(entry.initiatorType, url),
              status: entry.responseStatus || 200,
              size: size > 0 ? size : null,
              startMs: Math.max(0, Math.round(entry.startTime - originStart)),
              ms: Math.max(0, Math.round(entry.duration)),
            },
            300,
          );
        }
      });
      observer.observe({ type: "resource", buffered: true });
    } catch {
      // ignore unsupported observer options
    }
  }

  const snapshot = () => ({ url: clean(location.href), console: [...logs.console], network: [...logs.network] });
  window.__qaCapture = snapshot;

  // Read-only bridge so the isolated extension draw overlay can display live Network & Console tabs
  addEventListener("message", (event) => {
    if (event.source !== window || event.data?.type !== "qa-capture-logs-req") return;
    window.postMessage({ type: "qa-capture-logs-res", logs: snapshot() }, "*");
  });
})();
