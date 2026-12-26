const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const { recording, scope, paused } = await chrome.storage.session.get(["recording", "scope", "paused"]);
const prefs = await chrome.storage.local.get({ mic: true, tabAudio: true });
const status = document.getElementById("status");
const record = document.getElementById("record");
const recordScreen = document.getElementById("recordScreen");
const pause = document.getElementById("pause");
const audioOpts = document.getElementById("audioOpts");
const micInput = document.getElementById("mic");
const tabAudioInput = document.getElementById("tabAudio");

micInput.checked = !!prefs.mic;
tabAudioInput.checked = !!prefs.tabAudio;
micInput.addEventListener("change", () => chrome.storage.local.set({ mic: micInput.checked }));
tabAudioInput.addEventListener("change", () => chrome.storage.local.set({ tabAudio: tabAudioInput.checked }));

if (recording) {
  audioOpts.hidden = true;
  recordScreen.hidden = true;
  pause.hidden = false;
  pause.textContent = paused ? "Lanjut rekam" : "Jeda rekam";
  record.textContent = "Stop rekam";
  record.classList.add("stop");
  status.textContent = paused
    ? "Rekaman sedang dijeda."
    : scope === "all"
      ? "Merekam seluruh layar — toolbar aktif di semua tab."
      : "Merekam tab ini — toolbar aktif hanya di tab ini.";
}

async function run(type, extra = {}) {
  const reply = await chrome.runtime.sendMessage({ type, tab, ...extra });
  if (reply?.error) status.textContent = `Gagal: ${reply.error}`;
  else window.close();
}

pause.addEventListener("click", () => run(paused ? "resume" : "pause"));
record.addEventListener("click", () =>
  recording ? run("stop") : run("record", { mic: micInput.checked, tabAudio: tabAudioInput.checked }),
);
recordScreen.addEventListener("click", () =>
  run("recordScreen", { mic: micInput.checked, tabAudio: tabAudioInput.checked }),
);
document.getElementById("screenshot").addEventListener("click", () => run("screenshot"));
document.getElementById("draw").addEventListener("click", () => run("draw"));
