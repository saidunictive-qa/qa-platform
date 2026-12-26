// change this when the platform moves to a server, together with the matches in manifest.json
const APP = "http://127.0.0.1:3000";

const inPage = async (tabId, func, args = [], world = "ISOLATED") =>
  (await chrome.scripting.executeScript({ target: { tabId }, func, args, world }))[0].result;

const isScriptable = (url) => typeof url === "string" && /^https?:\/\//.test(url);

async function ensureHook(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["hook.js"], world: "MAIN" }).catch(() => {});
}

async function showDraw(tabId, recording, paused = false) {
  await ensureHook(tabId);
  await chrome.scripting.executeScript({ target: { tabId }, files: ["draw.js"] });
  await inPage(tabId, (value, isPaused) => window.__qaDraw.show(value, isPaused), [recording, paused]);
}

async function syncToolbarOnTab(tabId) {
  const { recording, scope, paused } = await chrome.storage.session.get(["recording", "scope", "paused"]);
  if (!recording) return;
  const shouldShow = scope === "all" || tabId === recording;
  if (!shouldShow) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab || !isScriptable(tab.url)) return;
  await showDraw(tabId, true, !!paused).catch(() => {});
}

async function broadcastTabs(func, args = []) {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.filter((t) => t.id && isScriptable(t.url)).map((t) => inPage(t.id, func, args).catch(() => {})),
  );
}

// Read Network & Console from a tab, falling back to PerformanceResourceTiming if hook wasn't loaded beforehand
async function readLogsFromTab(tabId) {
  if (!tabId || tabId <= 0) return null;
  try {
    return await inPage(
      tabId,
      () => {
        const hooked = window.__qaCapture?.();
        const fallbackNet = (performance.getEntriesByType?.("resource") || []).slice(-200).map((entry) => {
          let domain = "";
          let name = entry.name;
          try {
            const u = new URL(entry.name);
            domain = u.hostname;
            name = (u.pathname.split("/").filter(Boolean).at(-1) || u.pathname || u.hostname) + (u.search ? u.search.slice(0, 40) : "");
          } catch {
            // ignore
          }
          const size = entry.transferSize || entry.decodedBodySize || null;
          return {
            at: new Date().toISOString(),
            method: "GET",
            url: entry.name.slice(0, 500),
            domain,
            name: String(name).slice(0, 80),
            type: entry.initiatorType === "xmlhttprequest" ? "xhr" : entry.initiatorType || "other",
            status: entry.responseStatus || 200,
            size: size && size > 0 ? size : null,
            startMs: Math.max(0, Math.round(entry.startTime)),
            ms: Math.max(0, Math.round(entry.duration)),
          };
        });
        const net = hooked?.network?.length ? hooked.network : fallbackNet;
        const con = hooked?.console ?? [];
        return {
          logs: { url: location.origin + location.pathname, console: con, network: net },
          url: location.origin + location.pathname,
          agent: navigator.userAgent,
          viewport: `${innerWidth}x${innerHeight}`,
        };
      },
      [],
      "MAIN",
    );
  } catch {
    return null;
  }
}

async function send(tabId, media, fallbackTabId = 0) {
  // Prefer target tab logs; if empty, check fallback tab; always include structured logs object
  let page = await readLogsFromTab(tabId);
  if ((!page || (!page.logs.network.length && !page.logs.console.length)) && fallbackTabId && fallbackTabId !== tabId) {
    const alt = await readLogsFromTab(fallbackTabId);
    if (alt && (alt.logs.network.length || alt.logs.console.length)) page = alt;
  }
  const finalPage = page ?? {
    logs: { url: "", console: [], network: [] },
    url: "",
    agent: navigator.userAgent,
    viewport: "",
  };
  await chrome.storage.local.set({ capture: { ...finalPage, ...media } });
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
  await ensureHook(tab.id);
  await toolbar(false);
  const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 85 });
  await toolbar(true);
  await send(tab.id, { screenshot: image });
}

async function record(tab, { mic = true, tabAudio = true } = {}) {
  await ensureHook(tab.id);
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  if (!(await chrome.offscreen.hasDocument()))
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Merekam tab yang diuji",
    });
  const reply = await chrome.runtime.sendMessage({ type: "offscreen-start", streamId, source: "tab", mic, tabAudio });
  if (!reply?.ok) throw new Error(reply?.error ?? "Rekaman tidak bisa dimulai");
  await chrome.storage.session.set({ recording: tab.id, lastActiveTab: tab.id, scope: "tab", mode: "tab", paused: false });
  await chrome.action.setBadgeBackgroundColor({ color: "#e11d48" });
  await chrome.action.setBadgeText({ text: "REC" });
  await syncToolbarOnTab(tab.id);
}

// Opens a roomy helper window (820x660) so Chrome's native getDisplayMedia picker is never clipped
async function recordScreen(tab, { mic = true, tabAudio = true } = {}) {
  const q = new URLSearchParams({
    tabId: String(tab?.id || 0),
    mic: mic ? "1" : "0",
    tabAudio: tabAudio ? "1" : "0",
  });
  await chrome.windows.create({
    url: chrome.runtime.getURL(`recorder.html?${q}`),
    type: "popup",
    width: 820,
    height: 660,
    focused: true,
  });
}

async function screenStarted(tabId) {
  const target = tabId || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id;
  await chrome.storage.session.set({ recording: target || -1, lastActiveTab: target || 0, scope: "all", mode: "screen", paused: false });
  await chrome.action.setBadgeBackgroundColor({ color: "#e11d48" });
  await chrome.action.setBadgeText({ text: "REC" });
  if (target) {
    await syncToolbarOnTab(target);
    // Bring user right back to the tested tab to start testing immediately
    const tab = await chrome.tabs.get(target).catch(() => null);
    if (tab?.windowId) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
    await chrome.tabs.update(target, { active: true }).catch(() => {});
  }
}

async function togglePause(paused) {
  const { recording, mode } = await chrome.storage.session.get(["recording", "mode"]);
  if (!recording) return;
  const targetMsg = mode === "screen" ? (paused ? "screen-pause" : "screen-resume") : paused ? "offscreen-pause" : "offscreen-resume";
  await chrome.runtime.sendMessage({ type: targetMsg }).catch(() => {});
  await chrome.storage.session.set({ paused });
  await chrome.action.setBadgeBackgroundColor({ color: paused ? "#d97706" : "#e11d48" });
  await chrome.action.setBadgeText({ text: paused ? "PAU" : "REC" });
  await broadcastTabs((value) => window.__qaDraw?.setPaused(value), [paused]);
}

async function stopRecording() {
  const { mode } = await chrome.storage.session.get("mode");
  await chrome.runtime.sendMessage({ type: mode === "screen" ? "screen-stop" : "offscreen-stop" }).catch(() => {});
}

async function recorded(video) {
  const { recording, scope, lastActiveTab } = await chrome.storage.session.get(["recording", "scope", "lastActiveTab"]);
  await chrome.storage.session.remove(["recording", "scope", "lastActiveTab", "mode", "paused"]);
  await chrome.action.setBadgeText({ text: "" });
  await broadcastTabs(() => window.__qaDraw?.stopped());
  const primary = scope === "all" ? lastActiveTab || recording : recording;
  const fallback = scope === "all" ? recording : 0;
  await send(primary > 0 ? primary : 0, { video }, fallback > 0 ? fallback : 0);
  if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument().catch(() => {});
}

// Keep floating toolbar & hook synced on tab switches (when recording entire screen) and page reloads/navigations
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const { recording, scope } = await chrome.storage.session.get(["recording", "scope"]);
  if (!recording) return;
  if (scope === "all") {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab && isScriptable(tab.url)) {
      await chrome.storage.session.set({ lastActiveTab: tabId });
      await syncToolbarOnTab(tabId);
    }
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status !== "complete") return;
  await syncToolbarOnTab(tabId);
});

const actions = {
  screenshot: ({ tab }) => screenshot(tab),
  record: ({ tab, mic, tabAudio }) => record(tab, { mic, tabAudio }),
  recordScreen: ({ tab, mic, tabAudio }) => recordScreen(tab, { mic, tabAudio }),
  "screen-started": ({ tabId }) => screenStarted(tabId),
  draw: async ({ tab }) => {
    const { recording, scope, paused } = await chrome.storage.session.get(["recording", "scope", "paused"]);
    return showDraw(tab.id, !!recording && (scope === "all" || recording === tab.id), !!paused);
  },
  pause: () => togglePause(true),
  resume: () => togglePause(false),
  stop: () => stopRecording(),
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
