// src/config.ts
var DEFAULTS = {
  // apiBaseUrl: 'http://localhost:7024',
  apiBaseUrl: "https://func-ingka-ai-integration-api-test-a7cvgdhkexeda6gk.westeurope-01.azurewebsites.net",
  debugMode: false
};
var STORAGE_KEY = "ai_writer_cfg_v1";
async function getConfig() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(STORAGE_KEY, (data) => {
      const stored = data[STORAGE_KEY];
      resolve({ ...DEFAULTS, ...stored ?? {} });
    });
  });
}
async function setConfig(partial) {
  const current = await getConfig();
  const merged = { ...current, ...partial };
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [STORAGE_KEY]: merged }, resolve);
  });
}

// src/options/options.ts
document.addEventListener("DOMContentLoaded", async () => {
  const urlInput = document.getElementById("apiUrl");
  const debugCb = document.getElementById("debugMode");
  const saveBtn = document.getElementById("saveBtn");
  const saveMsg = document.getElementById("save-msg");
  const config = await getConfig();
  urlInput.value = config.apiBaseUrl;
  debugCb.checked = config.debugMode;
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    const newUrl = urlInput.value.trim().replace(/\/+$/, "");
    await setConfig({
      apiBaseUrl: newUrl || "http://localhost:7024",
      debugMode: debugCb.checked
    });
    urlInput.value = newUrl;
    saveMsg.style.opacity = "1";
    setTimeout(() => {
      saveMsg.style.opacity = "0";
    }, 2e3);
    saveBtn.disabled = false;
  });
});
