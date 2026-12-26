const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const { recording } = await chrome.storage.session.get("recording");
const status = document.getElementById("status");
const record = document.getElementById("record");
if (recording) record.textContent = "Stop rekam";

async function run(type) {
  const reply = await chrome.runtime.sendMessage({ type, tab });
  if (reply?.error) status.textContent = `Gagal: ${reply.error}`;
  else window.close();
}

record.addEventListener("click", () => run(recording ? "stop" : "record"));
document.getElementById("screenshot").addEventListener("click", () => run("screenshot"));
document.getElementById("draw").addEventListener("click", () => run("draw"));
