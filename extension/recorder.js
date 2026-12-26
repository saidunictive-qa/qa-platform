// Dedicated helper window so getDisplayMedia works reliably for Entire Screen / Window / Tab in Chrome MV3
const params = new URLSearchParams(location.search);
const originTabId = Number(params.get("tabId") || 0);
const micInput = document.getElementById("mic");
const sysAudioInput = document.getElementById("sysAudio");
const setupBox = document.getElementById("setup");
const activeBox = document.getElementById("active");
const startBtn = document.getElementById("start");
const pauseBtn = document.getElementById("pause");
const stopBtn = document.getElementById("stop");
const statusEl = document.getElementById("status");
const statusText = document.getElementById("statusText");
const errorEl = document.getElementById("error");

micInput.checked = params.get("mic") !== "0";
sysAudioInput.checked = params.get("tabAudio") !== "0";

let recorder;
let audioCtx;
let allStreams = [];
let tickTimer;
let activeMs = 0;
let lastTick = null;
const maxMs = 300_000;

function pickMime(withAudio) {
  const list = withAudio
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  if (!MediaRecorder.isTypeSupported) return "";
  return list.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function fmt(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function setPausedUI(paused) {
  statusEl.classList.toggle("paused", paused);
  pauseBtn.textContent = paused ? "Lanjut" : "Jeda";
  statusText.textContent = `${paused ? "DIJEDA" : "REC"} ${fmt(activeMs)} / ${fmt(maxMs)}`;
}

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = !msg;
}

function stopTimer() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = undefined;
  }
  lastTick = null;
}

function startTimer() {
  stopTimer();
  lastTick = Date.now();
  tickTimer = setInterval(() => {
    const now = Date.now();
    if (lastTick !== null) {
      activeMs += now - lastTick;
      lastTick = now;
    }
    statusText.textContent = `REC ${fmt(activeMs)} / ${fmt(maxMs)}`;
    if (activeMs >= maxMs && recorder && recorder.state !== "inactive") recorder.stop();
  }, 200);
}

function cleanup() {
  stopTimer();
  for (const stream of allStreams) stream.getTracks().forEach((t) => t.stop());
  allStreams = [];
  audioCtx?.close().catch(() => {});
  audioCtx = undefined;
}

async function begin() {
  showError("");
  startBtn.disabled = true;
  try {
    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { max: 1920 }, height: { max: 1080 } },
      audio: sysAudioInput.checked,
    });
    allStreams = [displayStream];

    let micStream;
    let micNotice = "";
    if (micInput.checked) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        allStreams.push(micStream);
      } catch {
        micNotice = "Mikrofon tidak diizinkan; merekam tanpa mikrofon.";
      }
    }

    const finalStream = new MediaStream(displayStream.getVideoTracks());
    const sysTracks = displayStream.getAudioTracks();
    const micTracks = micStream?.getAudioTracks() ?? [];
    let hasAudio = false;

    if (sysTracks.length && micTracks.length) {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      audioCtx.createMediaStreamSource(new MediaStream(sysTracks)).connect(dest);
      audioCtx.createMediaStreamSource(new MediaStream(micTracks)).connect(dest);
      dest.stream.getAudioTracks().forEach((t) => finalStream.addTrack(t));
      hasAudio = true;
    } else if (sysTracks.length) {
      sysTracks.forEach((t) => finalStream.addTrack(t));
      hasAudio = true;
    } else if (micTracks.length) {
      micTracks.forEach((t) => finalStream.addTrack(t));
      hasAudio = true;
    }

    const mimeType = pickMime(hasAudio);
    const options = { videoBitsPerSecond: 600_000, ...(mimeType ? { mimeType } : {}) };
    const chunks = [];
    const media = new MediaRecorder(finalStream, options);

    media.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    media.onstop = () => {
      cleanup();
      const reader = new FileReader();
      reader.onload = () => {
        chrome.runtime.sendMessage({ type: "recorded", video: reader.result }, () => {
          window.close();
        });
      };
      reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
    };
    displayStream.getVideoTracks()[0].onended = () => {
      if (media.state !== "inactive") media.stop();
    };

    media.start(1000);
    recorder = media;
    activeMs = 0;
    setupBox.hidden = true;
    activeBox.hidden = false;
    setPausedUI(false);
    if (micNotice) showError(micNotice);
    startTimer();

    // Shrink helper window neatly after picking screen and focus back on the tested tab
    const win = await chrome.windows.getCurrent().catch(() => null);
    if (win?.id) await chrome.windows.update(win.id, { width: 400, height: 220 }).catch(() => {});

    await chrome.runtime.sendMessage({ type: "screen-started", tabId: originTabId });
  } catch (err) {
    cleanup();
    startBtn.disabled = false;
    showError(err?.name === "NotAllowedError" ? "Pemilihan layar dibatalkan." : `Gagal merekam: ${err?.message || err}`);
  }
}

startBtn.addEventListener("click", begin);
pauseBtn.addEventListener("click", () => {
  if (!recorder) return;
  const wantPause = recorder.state === "recording";
  chrome.runtime.sendMessage({ type: wantPause ? "pause" : "resume" });
});
stopBtn.addEventListener("click", () => {
  if (recorder && recorder.state !== "inactive") recorder.stop();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "screen-pause" && recorder?.state === "recording") {
    recorder.pause();
    stopTimer();
    setPausedUI(true);
  }
  if (message.type === "screen-resume" && recorder?.state === "paused") {
    recorder.resume();
    startTimer();
    setPausedUI(false);
  }
  if (message.type === "screen-stop" && recorder && recorder.state !== "inactive") {
    recorder.stop();
  }
});
