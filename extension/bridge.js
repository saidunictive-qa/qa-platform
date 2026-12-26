// hands the stored capture to the platform's capture page
addEventListener("message", async (event) => {
  if (location.port !== "8081" || event.source !== window || event.data?.type !== "qa-capture-ready") return;
  const { capture } = await chrome.storage.local.get("capture");
  if (!capture) return;
  await chrome.storage.local.remove("capture");
  window.postMessage({ type: "qa-capture", capture }, location.origin);
});
