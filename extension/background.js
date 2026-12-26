// change this when the platform moves to a server, together with the matches in manifest.json
const APP = "http://127.0.0.1:8081";

const inPage = async (tabId, func, args = [], world = "ISOLATED") =>
  (await chrome.scripting.executeScript({ target: { tabId }, func, args, world }))[0].result;

async function showDraw(tabId, recording) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["draw.js"] });
  await inPage(tabId, (value) => window.__qaDraw.show(value), [recording]);
}

async function send(tabId, media) {
  // the recorded tab may be closed by now, the media is still worth keeping
  const page = await inPage(
    tabId,
    () => ({
      logs: window.__qaCapture?.(),
      url: location.origin + location.pathname,
      agent: navigator.userAgent,
      viewport: `${innerWidth}x${innerHeight}`,
    }),
    [],
    "MAIN",
  ).catch(() => ({ url: "", agent: navigator.userAgent, viewport: "" }));
  await chrome.storage.local.set({ capture: { ...page, ...media } });
  await chrome.tabs.create({ url: `${APP}/capture` });
}

async function screenshot(tab) {
  const toolbar = (visible) =>
    inPage(
      tab.id,
      (value) => {
        window.__qaDraw?.toolbar(value);
        return new Promise((done) => setTimeout(done, 100));
      },
      [visible],
    );
  await toolbar(false);
  const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 85 });
  await toolbar(true);
  await send(tab.id, { screenshot: image });
}

async function record(tab) {
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  if (!(await chrome.offscreen.hasDocument()))
    await chrome.offscreen.createDocument({ url: "offscreen.html", reasons: ["USER_MEDIA"], justification: "Merekam tab yang diuji" });
  const reply = await chrome.runtime.sendMessage({ type: "offscreen-start", streamId });
  if (!reply?.ok) throw new Error(reply?.error ?? "Rekaman tidak bisa dimulai");
  await chrome.storage.session.set({ recording: tab.id });
  await chrome.action.setBadgeBackgroundColor({ color: "#e11d48" });
  await chrome.action.setBadgeText({ text: "REC" });
  await showDraw(tab.id, true);
}

async function recorded(video) {
  const { recording } = await chrome.storage.session.get("recording");
  await chrome.storage.session.remove("recording");
  await chrome.action.setBadgeText({ text: "" });
  await inPage(recording, () => window.__qaDraw?.stopped()).catch(() => {});
  await send(recording, { video });
  await chrome.offscreen.closeDocument();
}

const actions = {
  screenshot: ({ tab }) => screenshot(tab),
  record: ({ tab }) => record(tab),
  draw: ({ tab }) => showDraw(tab.id, false),
  stop: () => chrome.runtime.sendMessage({ type: "offscreen-stop" }),
  recorded: ({ video }) => recorded(video),
};

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const action = actions[message.type];
  if (!action) return;
  action(message).then(
    () => reply({}),
    (error) => reply({ error: error.message }),
  );
  return true;
});
