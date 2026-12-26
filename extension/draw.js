// red boxes, arrows, freehand drawing, pause/stop controls, and live Network/Console drawer on top of the tested page
(() => {
  if (window.__qaDraw) return;
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      canvas { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
      nav { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 6px;
        border-radius: 14px; background: #2a2e33; box-shadow: 0 8px 30px rgba(0,0,0,.35); pointer-events: auto; max-width: calc(100vw - 24px); overflow-x: auto; }
      button { border: 0; border-radius: 9px; padding: 8px 11px; background: transparent; color: #fff;
        font: 600 12px system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
      button:hover { background: #444a52; }
      button[aria-pressed="true"], #stop { background: #e11d48; }
      #pause { background: #444a52; }
      #pause[data-paused="true"] { background: #d97706; }
      #logsBtn[aria-expanded="true"] { background: #3560c4; }
      #badge { display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; color: #fda4af; font: 700 11px system-ui, sans-serif; letter-spacing: .04em; white-space: nowrap; }
      #badge::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #e11d48; }
      #badge[data-paused="true"] { color: #fde68a; }
      #badge[data-paused="true"]::before { background: #f59e0b; }
      #drag { cursor: grab; color: #94a3b8; padding: 6px 5px; user-select: none; touch-action: none; font-size: 14px; line-height: 1; }
      #drag:active { cursor: grabbing; }
      #drawer { position: fixed; left: 50%; bottom: 68px; transform: translateX(-50%); width: min(920px, calc(100vw - 24px)); height: min(360px, 50vh);
        background: #fff; color: #2a2e33; border-radius: 14px; box-shadow: 0 18px 50px rgba(0,0,0,.32); border: 1px solid #d8dde3;
        display: flex; flex-direction: column; overflow: hidden; pointer-events: auto; font: 12px/1.4 system-ui, sans-serif; }
      .d-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; background: #f4f6f8; border-bottom: 1px solid #e2e8f0; }
      .d-tabs { display: flex; gap: 4px; }
      .d-tabs button { color: #475569; padding: 6px 10px; border-radius: 8px; }
      .d-tabs button:hover { background: #e2e8f0; }
      .d-tabs button.active { background: #2a2e33; color: #fff; }
      .d-filter { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid #e2e8f0; flex-wrap: wrap; }
      .d-filter input[type="text"] { flex: 1; min-width: 140px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 5px 8px; font: 12px system-ui, sans-serif; }
      .d-filter label { display: flex; align-items: center; gap: 5px; font-size: 12px; color: #334155; cursor: pointer; white-space: nowrap; }
      .d-types { display: flex; gap: 4px; padding: 6px 10px; border-bottom: 1px solid #e2e8f0; overflow-x: auto; }
      .d-types button { color: #334155; background: #f1f5f9; padding: 4px 8px; border-radius: 7px; font-size: 11px; }
      .d-types button.active { background: #2a2e33; color: #fff; }
      .d-body { flex: 1; overflow: auto; }
      table { width: 100%; border-collapse: collapse; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; }
      th { position: sticky; top: 0; background: #f8fafc; text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-family: system-ui, sans-serif; font-weight: 600; white-space: nowrap; }
      td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; max-width: 200px; overflow: hidden; text-overflow: ellipsis; }
      tr.bad td { color: #b91c1c; background: #fef2f2; }
      .ok { color: #15803d; font-weight: 600; }
      .wf { width: 90px; }
      .wf-track { position: relative; height: 8px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
      .wf-bar { position: absolute; top: 1px; bottom: 1px; min-width: 3px; border-radius: 3px; background: #64748b; }
      tr.bad .wf-bar { background: #e11d48; }
      .c-row { padding: 6px 10px; border-bottom: 1px solid #f1f5f9; font-family: ui-monospace, monospace; font-size: 11px; word-break: break-word; }
      .c-row.error { background: #fef2f2; color: #b91c1c; }
      .c-row.warn { background: #fffbeb; color: #b45309; }
      .empty { padding: 18px; text-align: center; color: #64748b; }
      [hidden] { display: none !important; }
    </style>
    <canvas></canvas>
    <section id="drawer" hidden>
      <div class="d-top">
        <div class="d-tabs">
          <button id="tabNet" class="active">Network (0)</button>
          <button id="tabCon">Console (0)</button>
        </div>
        <button id="closeDrawer" style="color:#475569">Tutup</button>
      </div>
      <div class="d-filter">
        <input id="q" type="text" placeholder="Filter..." />
        <label><input id="errOnly" type="checkbox" /> Errors only</label>
      </div>
      <div class="d-types" id="typesBar"></div>
      <div class="d-body" id="dBody"></div>
    </section>
    <nav>
      <span id="drag" title="Geser toolbar">⋮⋮</span>
      <span id="badge" hidden>REC</span>
      <button data-mode="off">Pakai aplikasi</button>
      <button data-mode="box">Kotak</button>
      <button data-mode="arrow">Panah</button>
      <button data-mode="pen">Coret</button>
      <button id="undo">Urungkan</button>
      <button id="clear">Hapus</button>
      <button id="logsBtn" aria-expanded="false">Log</button>
      <button id="pause" hidden>Jeda</button>
      <button id="stop" hidden>Stop rekam</button>
      <button id="close">Tutup</button>
    </nav>`;

  const canvas = root.querySelector("canvas");
  const bar = root.querySelector("nav");
  const drawer = root.getElementById("drawer");
  const stop = root.getElementById("stop");
  const pause = root.getElementById("pause");
  const badge = root.getElementById("badge");
  const drag = root.getElementById("drag");
  const logsBtn = root.getElementById("logsBtn");
  const tabNet = root.getElementById("tabNet");
  const tabCon = root.getElementById("tabCon");
  const typesBar = root.getElementById("typesBar");
  const dBody = root.getElementById("dBody");
  const qInput = root.getElementById("q");
  const errOnly = root.getElementById("errOnly");

  let shapes = [];
  let current;
  let mode = "off";
  let paused = false;
  let drawerOpen = false;
  let activeTab = "network";
  let typeFilter = "all";
  let cachedLogs = { console: [], network: [] };
  let pollTimer;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const fmtSize = (bytes) => {
    if (!bytes) return "-";
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KiB`;
  };
  const netGroup = (t) => {
    const low = String(t || "").toLowerCase();
    if (low === "fetch" || low === "xhr") return "fetch";
    if (low === "ws") return "ws";
    if (low === "script" || low === "js") return "js";
    if (low === "stylesheet" || low === "css") return "css";
    if (low === "media" || low === "img") return "media";
    if (low === "font") return "font";
    if (low === "document" || low === "doc") return "doc";
    return "other";
  };
  const netTypes = [
    ["all", "All"],
    ["fetch", "Fetch/XHR"],
    ["ws", "WS"],
    ["js", "JS"],
    ["css", "CSS"],
    ["media", "Media"],
    ["font", "Font"],
    ["doc", "Doc"],
    ["other", "Other"],
  ];

  const renderDrawer = () => {
    const net = cachedLogs.network || [];
    const con = cachedLogs.console || [];
    const netErr = net.filter((n) => !n.status || n.status >= 400).length;
    const conErr = con.filter((c) => c.level === "error").length;
    tabNet.textContent = `Network (${net.length}${netErr ? ` · ${netErr} err` : ""})`;
    tabCon.textContent = `Console (${con.length}${conErr ? ` · ${conErr} err` : ""})`;
    tabNet.classList.toggle("active", activeTab === "network");
    tabCon.classList.toggle("active", activeTab === "console");
    logsBtn.textContent = netErr + conErr > 0 ? `Log (${netErr + conErr}!)` : "Log";

    if (!drawerOpen) return;
    const q = qInput.value.trim().toLowerCase();
    const onlyErr = errOnly.checked;

    if (activeTab === "network") {
      typesBar.hidden = false;
      typesBar.innerHTML = netTypes
        .map(([val, label]) => `<button data-type="${val}" class="${typeFilter === val ? "active" : ""}">${label}</button>`)
        .join("");

      const rows = net.filter((n) => {
        if (typeFilter !== "all" && netGroup(n.type) !== typeFilter) return false;
        if (onlyErr && n.status && n.status < 400) return false;
        if (q && !`${n.name || ""} ${n.url || ""} ${n.domain || ""} ${n.method || ""} ${n.status || ""}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!rows.length) {
        dBody.innerHTML = `<div class="empty">Tidak ada request yang cocok.</div>`;
        return;
      }
      const minStart = Math.min(...rows.map((r) => r.startMs ?? 0));
      const maxEnd = Math.max(...rows.map((r) => (r.startMs ?? 0) + (r.ms ?? 0)), minStart + 1);
      const span = Math.max(1, maxEnd - minStart);
      dBody.innerHTML = `<table>
        <thead><tr><th>#</th><th>Name</th><th>Method</th><th>Status</th><th>Domain</th><th>Type</th><th>Size</th><th>Time</th><th>Waterfall</th></tr></thead>
        <tbody>${rows
          .map((n, i) => {
            const bad = !n.status || n.status >= 400;
            const left = (((n.startMs ?? 0) - minStart) / span) * 100;
            const width = Math.max(2, ((n.ms ?? 0) / span) * 100);
            return `<tr class="${bad ? "bad" : ""}" title="${esc(n.url)}">
              <td>${i + 1}</td>
              <td>${esc(n.name || n.url)}</td>
              <td>${esc(n.method || "GET")}</td>
              <td class="${bad ? "" : "ok"}">${esc(n.status || "ERR")}</td>
              <td>${esc(n.domain || "-")}</td>
              <td>${esc(n.type || "fetch")}</td>
              <td>${fmtSize(n.size)}</td>
              <td>${n.ms ?? 0} ms</td>
              <td class="wf"><div class="wf-track"><div class="wf-bar" style="left:${left.toFixed(1)}%;width:${Math.min(100 - left, width).toFixed(1)}%"></div></div></td>
            </tr>`;
          })
          .join("")}</tbody></table>`;
    } else {
      typesBar.hidden = true;
      const rows = con.filter((c) => {
        if (onlyErr && c.level !== "error" && c.level !== "warn") return false;
        if (q && !`${c.level || ""} ${c.message || ""}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!rows.length) {
        dBody.innerHTML = `<div class="empty">Tidak ada log console yang cocok.</div>`;
        return;
      }
      dBody.innerHTML = rows
        .map(
          (c) =>
            `<div class="c-row ${esc(c.level)}"><strong>[${esc(String(c.level || "log").toUpperCase())}]</strong> ${esc(c.message)}</div>`,
        )
        .join("");
    }
  };

  const requestLogs = () => window.postMessage({ type: "qa-capture-logs-req" }, "*");
  addEventListener("message", (event) => {
    if (event.source !== window || event.data?.type !== "qa-capture-logs-res" || !event.data.logs) return;
    cachedLogs = event.data.logs;
    renderDrawer();
  });

  const setDrawer = (open) => {
    drawerOpen = open;
    drawer.hidden = !open;
    logsBtn.setAttribute("aria-expanded", String(open));
    clearInterval(pollTimer);
    if (open) {
      requestLogs();
      pollTimer = setInterval(requestLogs, 1000);
    }
    renderDrawer();
  };

  const paint = () => {
    const scale = devicePixelRatio;
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    context.strokeStyle = "#e11d48";
    context.fillStyle = "#e11d48";
    context.lineWidth = 4;
    context.lineCap = context.lineJoin = "round";
    const head = 16;
    for (const shape of current ? [...shapes, current] : shapes) {
      const [first, ...rest] = shape.points;
      const last = rest.at(-1) ?? first;
      context.beginPath();
      if (shape.type === "box") {
        context.rect(first[0], first[1], last[0] - first[0], last[1] - first[1]);
        context.stroke();
      } else if (shape.type === "arrow") {
        const dx = last[0] - first[0];
        const dy = last[1] - first[1];
        const angle = Math.atan2(dy, dx);
        context.moveTo(first[0], first[1]);
        context.lineTo(last[0], last[1]);
        context.stroke();
        if (Math.hypot(dx, dy) > 4) {
          context.beginPath();
          context.moveTo(last[0], last[1]);
          context.lineTo(last[0] - head * Math.cos(angle - Math.PI / 6), last[1] - head * Math.sin(angle - Math.PI / 6));
          context.lineTo(last[0] - head * Math.cos(angle + Math.PI / 6), last[1] - head * Math.sin(angle + Math.PI / 6));
          context.closePath();
          context.fill();
        }
      } else {
        context.moveTo(...first);
        rest.forEach((point) => context.lineTo(...point));
        context.stroke();
      }
    }
  };

  const setMode = (next) => {
    mode = next;
    canvas.style.pointerEvents = mode === "off" ? "none" : "auto";
    for (const button of bar.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  };

  const setPaused = (value) => {
    paused = !!value;
    pause.textContent = paused ? "Lanjut" : "Jeda";
    pause.dataset.paused = String(paused);
    badge.textContent = paused ? "DIJEDA" : "REC";
    badge.dataset.paused = String(paused);
  };

  const close = () => {
    shapes = [];
    setDrawer(false);
    setMode("off");
    paint();
    host.remove();
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (mode === "off") return;
    canvas.setPointerCapture(event.pointerId);
    current = { type: mode, points: [[event.clientX, event.clientY]] };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!current) return;
    const pt = [event.clientX, event.clientY];
    current.points = current.type === "box" || current.type === "arrow" ? [current.points[0], pt] : [...current.points, pt];
    paint();
  });
  canvas.addEventListener("pointerup", () => {
    if (current && current.points.length > 1) shapes.push(current);
    current = undefined;
    paint();
  });

  // Allow dragging the floating toolbar anywhere on screen
  let dragState;
  drag.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    const rect = bar.getBoundingClientRect();
    dragState = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    drag.setPointerCapture(event.pointerId);
    bar.style.transform = "none";
    bar.style.bottom = "auto";
    bar.style.left = `${rect.left}px`;
    bar.style.top = `${rect.top}px`;
  });
  drag.addEventListener("pointermove", (event) => {
    if (!dragState) return;
    const x = Math.max(8, Math.min(innerWidth - bar.offsetWidth - 8, event.clientX - dragState.x));
    const y = Math.max(8, Math.min(innerHeight - bar.offsetHeight - 8, event.clientY - dragState.y));
    bar.style.left = `${x}px`;
    bar.style.top = `${y}px`;
  });
  drag.addEventListener("pointerup", () => {
    dragState = undefined;
  });

  // keep toolbar and drawer clicks from reaching the tested app
  for (const el of [bar, drawer]) {
    for (const type of ["pointerdown", "mousedown", "click", "keydown"]) el.addEventListener(type, (event) => event.stopPropagation());
  }
  bar.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.mode) setMode(button.dataset.mode);
    if (button.id === "undo") shapes.pop();
    if (button.id === "clear") shapes = [];
    if (button.id === "logsBtn") setDrawer(!drawerOpen);
    if (button.id === "pause") chrome.runtime.sendMessage({ type: paused ? "resume" : "pause" });
    if (button.id === "stop") chrome.runtime.sendMessage({ type: "stop" });
    if (button.id === "close") close();
    else paint();
  });
  tabNet.addEventListener("click", () => {
    activeTab = "network";
    renderDrawer();
  });
  tabCon.addEventListener("click", () => {
    activeTab = "console";
    renderDrawer();
  });
  root.getElementById("closeDrawer").addEventListener("click", () => setDrawer(false));
  qInput.addEventListener("input", renderDrawer);
  errOnly.addEventListener("change", renderDrawer);
  typesBar.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-type]");
    if (!btn) return;
    typeFilter = btn.dataset.type;
    renderDrawer();
  });

  addEventListener("keydown", (event) => event.key === "Escape" && (drawerOpen ? setDrawer(false) : mode !== "off" && setMode("off")), true);
  addEventListener("resize", paint);

  window.__qaDraw = {
    show(recording, isPaused = false) {
      stop.hidden = !recording;
      pause.hidden = !recording;
      badge.hidden = !recording;
      setPaused(isPaused);
      if (!host.isConnected) {
        document.documentElement.appendChild(host);
        setMode("off");
      }
      requestLogs();
      paint();
    },
    setPaused,
    stopped: () => {
      stop.hidden = true;
      pause.hidden = true;
      badge.hidden = true;
      setPaused(false);
    },
    toolbar: (visible) => {
      bar.style.visibility = visible ? "" : "hidden";
      drawer.style.visibility = visible ? "" : "hidden";
    },
  };
})();
