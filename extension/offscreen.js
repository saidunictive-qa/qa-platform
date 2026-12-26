// service workers cannot record, so the recorder lives in this hidden page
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
    if (activeMs >= maxMs && recorder && recorder.state !== "inactive") recorder.stop();
  }, 200);
}

function cleanup() {
  stopTimer();
  for (const stream of allStreams) stream.getTracks().forEach((track) => track.stop());
  allStreams = [];
  audioCtx?.close().catch(() => {});
  audioCtx = undefined;
  recorder = undefined;
  activeMs = 0;
}

async function start(streamId, { source = "tab", mic = false, tabAudio = true } = {}) {
  if (recorder && recorder.state !== "inactive") throw new Error("Masih merekam tab lain");
  const mediaSource = source === "desktop" ? "desktop" : "tab";
  const tabStream = await navigator.mediaDevices.getUserMedia({
    audio: tabAudio ? { mandatory: { chromeMediaSource: mediaSource, chromeMediaSourceId: streamId } } : false,
    video: { mandatory: { chromeMediaSource: mediaSource, chromeMediaSourceId: streamId, maxWidth: 1920, maxHeight: 1080 } },
  });
  allStreams = [tabStream];

  let micStream;
  if (mic) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      allStreams.push(micStream);
    } catch {
      // continue recording video/tab audio even if microphone permission is unavailable
    }
  }

  const finalStream = new MediaStream(tabStream.getVideoTracks());
  const tabAudioTracks = tabStream.getAudioTracks();
  const micAudioTracks = micStream?.getAudioTracks() ?? [];
  let hasAudio = false;

  if (tabAudioTracks.length || micAudioTracks.length) {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    if (tabAudioTracks.length) {
      const tabSource = audioCtx.createMediaStreamSource(new MediaStream(tabAudioTracks));
      tabSource.connect(dest);
      // keep tab audio audible to the user while capturing
      tabSource.connect(audioCtx.destination);
      hasAudio = true;
    }
    if (micAudioTracks.length) {
      const micSource = audioCtx.createMediaStreamSource(new MediaStream(micAudioTracks));
      // do not route mic back to speakers to prevent feedback
      micSource.connect(dest);
      hasAudio = true;
    }
    dest.stream.getAudioTracks().forEach((track) => finalStream.addTrack(track));
  }

  const mimeType = pickMime(hasAudio);
  const options = { videoBitsPerSecond: 600_000, ...(mimeType ? { mimeType } : {}) };
  const chunks = [];
  const media = new MediaRecorder(finalStream, options);
  const stop = () => media.state !== "inactive" && media.stop();
  activeMs = 0;

  media.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  media.onstop = () => {
    cleanup();
    const reader = new FileReader();
    reader.onload = () => chrome.runtime.sendMessage({ type: "recorded", video: reader.result });
    reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
  };
  tabStream.getVideoTracks()[0].onended = stop;
  media.start(1000);
  recorder = media;
  startTimer();
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.type === "offscreen-pause" && recorder?.state === "recording") {
    recorder.pause();
    stopTimer();
    reply({ ok: true, paused: true });
    return;
  }
  if (message.type === "offscreen-resume" && recorder?.state === "paused") {
    recorder.resume();
    startTimer();
    reply({ ok: true, paused: false });
    return;
  }
  if (message.type === "offscreen-stop" && recorder && recorder.state !== "inactive") {
    recorder.stop();
    reply({ ok: true });
    return;
  }
  if (message.type !== "offscreen-start") return;
  start(message.streamId, { source: message.source, mic: message.mic, tabAudio: message.tabAudio }).then(
    () => reply({ ok: true }),
    (error) => {
      cleanup();
      reply({ ok: false, error: error.message });
    },
  );
  return true;
});
