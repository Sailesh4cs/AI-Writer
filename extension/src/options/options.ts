import { getConfig, setConfig } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// Options Page Logic
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const urlInput = document.getElementById('apiUrl') as HTMLInputElement;
  const debugCb = document.getElementById('debugMode') as HTMLInputElement;
  const saveBtn = document.getElementById('saveBtn') as HTMLButtonElement;
  const saveMsg = document.getElementById('save-msg') as HTMLSpanElement;

  // Load existing config
  const config = await getConfig();
  urlInput.value = config.apiBaseUrl;
  debugCb.checked = config.debugMode;

  // Save config
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    const newUrl = urlInput.value.trim().replace(/\/+$/, ''); // remove trailing slash

    await setConfig({
      apiBaseUrl: newUrl || 'http://localhost:7024',
      debugMode: debugCb.checked,
    });

    urlInput.value = newUrl;

    saveMsg.style.opacity = '1';
    setTimeout(() => { saveMsg.style.opacity = '0'; }, 2000);
    saveBtn.disabled = false;
  });
});
