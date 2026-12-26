// service workers cannot record, so the recorder lives in this hidden page
let recorder;

async function start(streamId) {
  if (recorder?.state === "recording") throw new Error("Masih merekam tab lain");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId, maxWidth: 1920, maxHeight: 1080 } },
  });
  const chunks = [];
  const media = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 1_500_000 });
  const stop = () => media.state === "recording" && media.stop();
  const limit = setTimeout(stop, 90_000);
  media.ondataavailable = (event) => chunks.push(event.data);
  media.onstop = () => {
    clearTimeout(limit);
    stream.getTracks().forEach((track) => track.stop());
    const reader = new FileReader();
    reader.onload = () => chrome.runtime.sendMessage({ type: "recorded", video: reader.result });
    reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
  };
  stream.getVideoTracks()[0].onended = stop;
  media.start(1000);
  recorder = media;
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.type === "offscreen-stop" && recorder?.state === "recording") recorder.stop();
  if (message.type !== "offscreen-start") return;
  start(message.streamId).then(
    () => reply({ ok: true }),
    (error) => reply({ ok: false, error: error.message }),
  );
  return true;
});
