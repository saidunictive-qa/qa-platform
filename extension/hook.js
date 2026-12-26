// keeps the last console and network entries in page memory, nothing leaves until capture is clicked
(() => {
  if (window.__qaCapture) return;
  const logs = { console: [], network: [] };
  const secret = /token|password|passwd|secret|key|auth|session|code|signature/i;

  const push = (list, entry) => {
    list.push({ at: new Date().toISOString(), ...entry });
    if (list.length > 200) list.shift();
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
  const say = (level, parts) => push(logs.console, { level, message: mask(parts.map(text).join(" ")).slice(0, 1000) });

  for (const level of ["log", "info", "warn", "error"]) {
    const original = console[level];
    console[level] = function (...args) {
      say(level, args);
      return original.apply(this, args);
    };
  }
  addEventListener("error", (e) => e.message && say("error", [`${e.message} (${clean(e.filename)}:${e.lineno})`]));
  addEventListener("unhandledrejection", (e) => say("error", ["Unhandled rejection:", e.reason]));

  const request = (method, url, status, started) =>
    push(logs.network, { method: method.toUpperCase(), url: clean(url), status, ms: Math.round(performance.now() - started) });

  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const started = performance.now();
    const method = init?.method || input?.method || "GET";
    const url = input?.url || String(input);
    const result = originalFetch.apply(this, arguments);
    result.then(
      (response) => request(method, url, response.status, started),
      () => request(method, url, 0, started),
    );
    return result;
  };

  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__qa = { method, url };
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    const started = performance.now();
    this.addEventListener("loadend", () => this.__qa && request(this.__qa.method, this.__qa.url, this.status, started));
    return send.apply(this, arguments);
  };

  window.__qaCapture = () => ({ url: clean(location.href), console: [...logs.console], network: [...logs.network] });
})();
