// red boxes and freehand drawing on top of the page being tested
(() => {
  if (window.__qaDraw) return;
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      canvas { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
      nav { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 4px; padding: 6px;
        border-radius: 14px; background: #2a2e33; box-shadow: 0 8px 30px rgba(0,0,0,.35); pointer-events: auto; }
      button { border: 0; border-radius: 9px; padding: 8px 12px; background: transparent; color: #fff;
        font: 600 13px system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
      button:hover { background: #444a52; }
      button[aria-pressed="true"], #stop { background: #e11d48; }
      [hidden] { display: none; }
    </style>
    <canvas></canvas>
    <nav>
      <button data-mode="off">Pakai aplikasi</button>
      <button data-mode="box">Kotak</button>
      <button data-mode="pen">Coret</button>
      <button id="undo">Urungkan</button>
      <button id="clear">Hapus</button>
      <button id="stop" hidden>Stop rekam</button>
      <button id="close">Tutup</button>
    </nav>`;

  const canvas = root.querySelector("canvas");
  const bar = root.querySelector("nav");
  const stop = root.getElementById("stop");
  let shapes = [];
  let current;
  let mode = "off";

  const paint = () => {
    const scale = devicePixelRatio;
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    context.strokeStyle = "#e11d48";
    context.lineWidth = 4;
    context.lineCap = context.lineJoin = "round";
    for (const shape of current ? [...shapes, current] : shapes) {
      const [first, ...rest] = shape.points;
      const last = rest.at(-1) ?? first;
      context.beginPath();
      if (shape.type === "box") context.rect(first[0], first[1], last[0] - first[0], last[1] - first[1]);
      else {
        context.moveTo(...first);
        rest.forEach((point) => context.lineTo(...point));
      }
      context.stroke();
    }
  };

  const setMode = (next) => {
    mode = next;
    canvas.style.pointerEvents = mode === "off" ? "none" : "auto";
    for (const button of bar.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  };

  const close = () => {
    shapes = [];
    setMode("off");
    paint();
    host.remove();
  };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    current = { type: mode, points: [[event.clientX, event.clientY]] };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!current) return;
    current.points.push([event.clientX, event.clientY]);
    paint();
  });
  canvas.addEventListener("pointerup", () => {
    if (current && current.points.length > 1) shapes.push(current);
    current = undefined;
    paint();
  });

  // keep toolbar clicks from reaching the tested app
  for (const type of ["pointerdown", "mousedown", "click"]) bar.addEventListener(type, (event) => event.stopPropagation());
  bar.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.mode) setMode(button.dataset.mode);
    if (button.id === "undo") shapes.pop();
    if (button.id === "clear") shapes = [];
    if (button.id === "stop") chrome.runtime.sendMessage({ type: "stop" });
    if (button.id === "close") close();
    else paint();
  });
  addEventListener("keydown", (event) => event.key === "Escape" && mode !== "off" && setMode("off"), true);
  addEventListener("resize", paint);

  window.__qaDraw = {
    show(recording) {
      stop.hidden = !recording;
      if (!host.isConnected) {
        document.documentElement.appendChild(host);
        setMode("off");
      }
      paint();
    },
    stopped: () => (stop.hidden = true),
    toolbar: (visible) => (bar.style.visibility = visible ? "" : "hidden"),
  };
})();
