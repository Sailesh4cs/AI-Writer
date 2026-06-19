"use strict";
(() => {
  // src/config.ts
  var DEFAULTS = {
    apiBaseUrl: "http://localhost:7024",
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
  var _debugEnabled = false;
  var PREFIX = "[AI Writer]";
  function initLogger(debugMode) {
    _debugEnabled = debugMode;
  }
  function log(message, ...args) {
    if (_debugEnabled) {
      console.log(`${PREFIX} ${message}`, ...args);
    }
  }
  function warn(message, ...args) {
    if (_debugEnabled) {
      console.warn(`${PREFIX} \u26A0 ${message}`, ...args);
    }
  }
  function logError(message, ...args) {
    console.error(`${PREFIX} \u2716 ${message}`, ...args);
  }

  // src/auth/sessionExtractor.ts
  var AUTH0_KEY_PREFIX = "@@auth0spajs@@";
  function decodeJwtPayload(jwt) {
    try {
      const parts = jwt.split(".");
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "===".slice((base64.length + 3) % 4);
      return JSON.parse(atob(padded));
    } catch {
      return null;
    }
  }
  function buildIdentity(user) {
    if (typeof user.email !== "string" || !user.email) return null;
    return {
      email: user.email,
      name: typeof user.name === "string" ? user.name : void 0,
      sub: typeof user.sub === "string" ? user.sub : void 0
    };
  }
  function extractContentfulUser() {
    try {
      const auth0Keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(AUTH0_KEY_PREFIX)) {
          auth0Keys.push(key);
        }
      }
      if (auth0Keys.length === 0) {
        warn("No Auth0 localStorage keys found \u2014 user may not be logged into Contentful");
        return null;
      }
      log(`Found ${auth0Keys.length} Auth0 session key(s)`);
      for (const key of auth0Keys) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let entry;
        try {
          entry = JSON.parse(raw);
        } catch {
          warn(`Failed to parse Auth0 cache for key: ${key}`);
          continue;
        }
        const decoded = entry.body?.decodedToken?.user;
        if (decoded) {
          const identity = buildIdentity(decoded);
          if (identity) {
            log(`User extracted via decodedToken.user: ${identity.email}`);
            return identity;
          }
        }
        const idToken = entry.body?.id_token;
        if (idToken) {
          const payload = decodeJwtPayload(idToken);
          if (payload) {
            const identity = buildIdentity(payload);
            if (identity) {
              log(`User extracted via id_token JWT: ${identity.email}`);
              return identity;
            }
          }
        }
        const accessToken = entry.body?.access_token;
        if (accessToken) {
          const payload = decodeJwtPayload(accessToken);
          if (payload) {
            const identity = buildIdentity(payload);
            if (identity) {
              log(`User extracted via access_token JWT: ${identity.email}`);
              return identity;
            }
          }
        }
      }
      warn("Auth0 session keys found but no email could be extracted");
      return null;
    } catch (err) {
      warn("Unexpected error accessing localStorage:", err);
      return null;
    }
  }

  // src/auth/userValidator.ts
  var VALIDATE_TIMEOUT_MS = 8e3;
  async function callValidateEndpoint(config, body) {
    const url = `${config.apiBaseUrl}/api/assistant/validate`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), VALIDATE_TIMEOUT_MS);
    log(`Calling /validate: ${url} for ${body.email}`);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.status === 401 || res.status === 403) {
        warn(`Validation rejected by server: HTTP ${res.status}`);
        return { authorized: false, reason: `http_${res.status}` };
      }
      if (!res.ok) {
        warn(`Validation server error: HTTP ${res.status}`);
        return { authorized: false, reason: "server_error" };
      }
      const data = await res.json();
      if (typeof data["authorized"] !== "boolean") {
        warn("Validate endpoint returned unexpected response shape", data);
        return { authorized: false, reason: "invalid_response" };
      }
      return {
        authorized: data["authorized"],
        userId: typeof data["userId"] === "string" ? data["userId"] : void 0,
        displayName: typeof data["displayName"] === "string" ? data["displayName"] : void 0,
        role: typeof data["role"] === "string" ? data["role"] : void 0,
        reason: typeof data["reason"] === "string" ? data["reason"] : void 0
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") {
        warn("Validate request timed out after", VALIDATE_TIMEOUT_MS, "ms");
        return { authorized: false, reason: "timeout" };
      }
      logError("Validate network error:", err);
      return { authorized: false, reason: "network_error" };
    }
  }
  async function validateUser(config, userIdentity) {
    if (!userIdentity) {
      log("validateUser: no identity available, skipping network call");
      return { authorized: false, reason: "no_session" };
    }
    log(`validateUser: checking ${userIdentity.email}`);
    const body = {
      email: userIdentity.email,
      name: userIdentity.name,
      sub: userIdentity.sub,
      source: "contentful-ai-writer-extension",
      clientTimestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
    return callValidateEndpoint(config, body);
  }

  // src/content/selection.ts
  var SUPPORTED_INPUT_TYPES = /* @__PURE__ */ new Set([
    "text",
    "search",
    "url",
    "email",
    "password",
    "tel",
    "number"
  ]);
  function classifyEditable(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === "textarea") return "textarea";
    if (tag === "input") {
      const type = (el.type ?? "text").toLowerCase();
      return SUPPORTED_INPUT_TYPES.has(type) ? "input" : "unsupported";
    }
    if (el.isContentEditable) {
      if (el.id === "ai-writer-menu-host" || el.id === "ai-writer-panel-host") {
        return "unsupported";
      }
      return "contenteditable";
    }
    return "unsupported";
  }
  function findNearestEditable(node) {
    let current = node;
    while (current && current !== document.body && current !== document.documentElement) {
      if (current.nodeType === Node.ELEMENT_NODE) {
        const type = classifyEditable(current);
        if (type !== "unsupported") {
          return current;
        }
      }
      current = current.parentNode;
    }
    return null;
  }
  function detectSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return null;
    }
    const rawText = sel.toString();
    const text = rawText.trim();
    if (!text) {
      return null;
    }
    const anchorNode = sel.anchorNode;
    if (!anchorNode) {
      warn("Selection has no anchor node");
      return null;
    }
    const editableEl = findNearestEditable(anchorNode);
    if (!editableEl) {
      return null;
    }
    const editableType = classifyEditable(editableEl);
    if (editableType === "unsupported") {
      return null;
    }
    log(`Selection: "${text.slice(0, 50)}${text.length > 50 ? "\u2026" : ""}" in [${editableType}]`);
    const result = {
      text,
      // Clone the Range now, before any UI renders and potentially clears selection
      savedRange: editableType === "contenteditable" ? sel.getRangeAt(0).cloneRange() : null,
      anchorNode,
      editableEl,
      editableType
    };
    if (editableType === "input" || editableType === "textarea") {
      const inputEl = editableEl;
      result.selectionStart = inputEl.selectionStart ?? void 0;
      result.selectionEnd = inputEl.selectionEnd ?? void 0;
    }
    return result;
  }
  function getSelectionRect() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return rect;
  }

  // src/content/contextExtractor.ts
  function parseEntryId(url) {
    return url.match(/\/entries\/([A-Za-z0-9]+)/)?.[1] ?? null;
  }
  function parseContentTypeId(url) {
    return url.match(/\/content.types\/([A-Za-z0-9_-]+)/i)?.[1] ?? url.match(/content_types\/([A-Za-z0-9_-]+)/i)?.[1] ?? null;
  }
  function findFieldLabel(editableEl) {
    const ariaLabel = editableEl.getAttribute("aria-label");
    if (ariaLabel?.trim()) return ariaLabel.trim();
    const labelledBy = editableEl.getAttribute("aria-labelledby");
    if (labelledBy) {
      const labelEl = document.getElementById(labelledBy);
      if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
    }
    let current = editableEl.parentElement;
    for (let depth = 0; depth < 8 && current; depth++) {
      const label = current.querySelector("label");
      if (label?.textContent?.trim()) return label.textContent.trim();
      const testLabel = current.querySelector('[data-test-id="field-label"]');
      if (testLabel?.textContent?.trim()) return testLabel.textContent.trim();
      const heading = current.querySelector('h4, h5, [class*="fieldName"]');
      if (heading?.textContent?.trim()) return heading.textContent.trim();
      current = current.parentElement;
    }
    return null;
  }
  function findLocale(editableEl) {
    let current = editableEl;
    for (let depth = 0; depth < 8 && current; depth++) {
      const locale = current.getAttribute("data-locale");
      if (locale?.trim()) return locale.trim();
      current = current.parentElement;
    }
    return null;
  }
  function extractPageContext() {
    const url = location.href;
    const ctx = {
      url,
      hostname: location.hostname,
      title: document.title,
      entryId: parseEntryId(url),
      contentTypeId: parseContentTypeId(url)
    };
    log("PageContext:", ctx);
    return ctx;
  }
  function extractFieldContext(sel) {
    const el = sel.editableEl;
    const ctx = {
      fieldLabel: findFieldLabel(el),
      fieldId: el.id || null,
      fieldName: el.getAttribute("name"),
      locale: findLocale(el),
      editableType: sel.editableType
    };
    log("FieldContext:", ctx);
    return ctx;
  }

  // src/content/fieldAdapters/inputAdapter.ts
  var inputAdapter = {
    editableType: "input",
    getSelectionText(el) {
      const input = el;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      if (start === null || end === null || start === end) return null;
      return input.value.slice(start, end) || null;
    },
    replace(el, newText, _savedRange, selectionStart, selectionEnd) {
      const input = el;
      if (selectionStart === void 0 || selectionEnd === void 0) {
        warn("inputAdapter.replace: selectionStart/End missing \u2014 cannot replace");
        return false;
      }
      if (selectionStart > input.value.length || selectionEnd > input.value.length) {
        warn("inputAdapter.replace: indices out of bounds \u2014 field content may have changed");
        return false;
      }
      const before = input.value.slice(0, selectionStart);
      const after = input.value.slice(selectionEnd);
      input.value = before + newText + after;
      const cursor = selectionStart + newText.length;
      input.setSelectionRange(cursor, cursor);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      log(`inputAdapter: replaced [${selectionStart}:${selectionEnd}] \u2192 "${newText.slice(0, 40)}"`);
      return true;
    }
  };

  // src/content/fieldAdapters/textareaAdapter.ts
  var textareaAdapter = {
    editableType: "textarea",
    getSelectionText(el) {
      const ta = el;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start === null || end === null || start === end) return null;
      return ta.value.slice(start, end) || null;
    },
    replace(el, newText, _savedRange, selectionStart, selectionEnd) {
      const ta = el;
      if (selectionStart === void 0 || selectionEnd === void 0) {
        warn("textareaAdapter.replace: selectionStart/End missing \u2014 cannot replace");
        return false;
      }
      if (selectionStart > ta.value.length || selectionEnd > ta.value.length) {
        warn("textareaAdapter.replace: indices out of bounds \u2014 field content may have changed");
        return false;
      }
      const before = ta.value.slice(0, selectionStart);
      const after = ta.value.slice(selectionEnd);
      ta.value = before + newText + after;
      const cursor = selectionStart + newText.length;
      ta.setSelectionRange(cursor, cursor);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
      log(`textareaAdapter: replaced [${selectionStart}:${selectionEnd}] \u2192 "${newText.slice(0, 40)}"`);
      return true;
    }
  };

  // src/content/fieldAdapters/contentEditableAdapter.ts
  var contentEditableAdapter = {
    editableType: "contenteditable",
    getSelectionText(_el) {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
      return sel.toString().trim() || null;
    },
    replace(el, newText, savedRange, _selectionStart, _selectionEnd) {
      if (!savedRange) {
        warn("contentEditableAdapter.replace: no savedRange provided \u2014 aborting");
        return false;
      }
      if (!document.body.contains(savedRange.commonAncestorContainer)) {
        warn("contentEditableAdapter.replace: savedRange nodes are detached from document \u2014 aborting");
        return false;
      }
      if (!el.contains(savedRange.commonAncestorContainer)) {
        warn("contentEditableAdapter.replace: savedRange is outside the editor element \u2014 aborting");
        return false;
      }
      try {
        el.focus();
        const sel = window.getSelection();
        if (!sel) {
          warn("contentEditableAdapter.replace: window.getSelection() returned null");
          return false;
        }
        sel.removeAllRanges();
        sel.addRange(savedRange);
        savedRange.deleteContents();
        const textNode = document.createTextNode(newText);
        savedRange.insertNode(textNode);
        savedRange.setStartAfter(textNode);
        savedRange.setEndAfter(textNode);
        sel.removeAllRanges();
        sel.addRange(savedRange);
        el.normalize();
        el.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: newText
        }));
        log(`contentEditableAdapter: replaced selection with "${newText.slice(0, 40)}"`);
        return true;
      } catch (err) {
        warn("contentEditableAdapter.replace: unexpected error during replacement:", err);
        return false;
      }
    }
  };

  // src/ui/styles.ts
  var FLOATING_MENU_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :host { all: initial; }

  .ai-menu {
    position: fixed;
    z-index: 2147483647;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 192px;
    background: #0f0f23;
    border: 1px solid rgba(108,99,255,0.35);
    border-radius: 12px;
    padding: 6px;
    box-shadow:
      0 8px 32px rgba(0,0,0,0.55),
      0 2px 8px rgba(0,0,0,0.35),
      inset 0 1px 0 rgba(255,255,255,0.06);
    animation: aiMenuIn 0.14s cubic-bezier(0.16,1,0.3,1);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }

  @keyframes aiMenuIn {
    from { opacity: 0; transform: translateY(8px) scale(0.96); }
    to   { opacity: 1; transform: translateY(0)  scale(1); }
  }

  .ai-menu-header {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 8px 7px;
    border-bottom: 1px solid rgba(255,255,255,0.07);
    margin-bottom: 3px;
  }

  .ai-menu-logo {
    width: 20px; height: 20px;
    border-radius: 5px;
    background: linear-gradient(135deg, #6c63ff 0%, #3ecfcf 100%);
    display: flex; align-items: center; justify-content: center;
    font-size: 10px; font-weight: 800; color: #fff;
    flex-shrink: 0;
    letter-spacing: -0.5px;
  }

  .ai-menu-title {
    font-size: 11px; font-weight: 600;
    color: rgba(255,255,255,0.45);
    letter-spacing: 0.6px;
    text-transform: uppercase;
    font-family: inherit;
  }

  .ai-menu-btn {
    display: flex; align-items: center; gap: 9px;
    width: 100%;
    padding: 7px 10px;
    border: none; background: transparent;
    color: rgba(255,255,255,0.82);
    font-size: 13px; font-family: inherit;
    cursor: pointer; border-radius: 7px;
    text-align: left;
    transition: background 0.1s, color 0.1s;
    line-height: 1;
  }

  .ai-menu-btn:hover {
    background: rgba(108,99,255,0.22);
    color: #fff;
  }

  .btn-icon {
    font-size: 14px; width: 18px;
    text-align: center; flex-shrink: 0;
    line-height: 1;
  }

  .btn-label { flex: 1; }

  .chevron {
    font-size: 9px; opacity: 0.4;
    transition: transform 0.15s;
    font-style: normal;
  }

  .chevron.open { transform: rotate(180deg); opacity: 0.7; }

  .tone-submenu {
    display: none;
    flex-direction: column;
    gap: 1px;
    padding: 4px 0 2px 28px;
    border-top: 1px solid rgba(255,255,255,0.05);
    margin-top: 2px;
  }

  .tone-submenu.visible { display: flex; }

  .tone-btn {
    display: flex; align-items: center; gap: 7px;
    width: 100%;
    padding: 6px 10px;
    border: none; background: transparent;
    color: rgba(255,255,255,0.6);
    font-size: 12px; font-family: inherit;
    cursor: pointer; border-radius: 6px;
    text-align: left;
    transition: background 0.1s, color 0.1s;
  }

  .tone-btn:hover {
    background: rgba(62,207,207,0.15);
    color: #3ecfcf;
  }

  .tone-dot {
    width: 5px; height: 5px;
    border-radius: 50%;
    background: rgba(255,255,255,0.25);
    flex-shrink: 0;
  }
`;
  var AI_PANEL_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :host { all: initial; }

  .panel {
    position: fixed;
    bottom: 24px; right: 24px;
    z-index: 2147483646;
    width: 400px;
    max-width: calc(100vw - 48px);
    background: #0d0d22;
    border: 1px solid rgba(108,99,255,0.28);
    border-radius: 16px;
    overflow: hidden;
    box-shadow:
      0 24px 64px rgba(0,0,0,0.65),
      0 6px 20px rgba(108,99,255,0.12),
      inset 0 1px 0 rgba(255,255,255,0.06);
    animation: panelIn 0.2s cubic-bezier(0.16,1,0.3,1);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }

  @keyframes panelIn {
    from { opacity: 0; transform: scale(0.94) translateY(10px); }
    to   { opacity: 1; transform: scale(1)    translateY(0); }
  }

  .panel-header {
    display: flex; align-items: flex-start;
    justify-content: space-between;
    padding: 14px 16px 12px;
    background: linear-gradient(135deg,
      rgba(108,99,255,0.18) 0%,
      rgba(62,207,207,0.08) 100%);
    border-bottom: 1px solid rgba(255,255,255,0.07);
  }

  .header-left { display: flex; flex-direction: column; gap: 3px; }

  .panel-title {
    display: flex; align-items: center; gap: 8px;
    font-size: 13px; font-weight: 600; color: #fff;
    font-family: inherit;
  }

  .panel-badge {
    background: linear-gradient(135deg, #6c63ff, #3ecfcf);
    color: #fff; font-size: 10px; font-weight: 800;
    padding: 2px 7px; border-radius: 20px;
    letter-spacing: 0.3px;
  }

  .panel-action-label {
    font-size: 11px; color: rgba(255,255,255,0.4);
    padding-left: 2px;
    font-family: inherit;
  }

  .close-btn {
    background: transparent; border: none;
    color: rgba(255,255,255,0.35);
    font-size: 20px; cursor: pointer;
    line-height: 1; padding: 0 3px;
    border-radius: 4px;
    transition: color 0.1s, background 0.1s;
    font-family: inherit;
    flex-shrink: 0;
  }

  .close-btn:hover { color: #fff; background: rgba(255,255,255,0.08); }

  .panel-body {
    padding: 14px 16px;
    display: flex; flex-direction: column; gap: 12px;
  }

  .section-label {
    font-size: 10px; font-weight: 600;
    color: rgba(255,255,255,0.3);
    text-transform: uppercase; letter-spacing: 0.9px;
    margin-bottom: 5px;
    font-family: inherit;
  }

  .selected-text-box {
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 8px; padding: 10px 12px;
    font-size: 13px; color: rgba(255,255,255,0.6);
    line-height: 1.55;
    max-height: 76px; overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    font-family: inherit;
  }

  .loading-state {
    display: flex; align-items: center; gap: 10px;
    padding: 14px 12px;
    color: rgba(255,255,255,0.45); font-size: 13px;
    font-family: inherit;
  }

  .spinner {
    width: 18px; height: 18px; flex-shrink: 0;
    border: 2px solid rgba(108,99,255,0.25);
    border-top-color: #6c63ff;
    border-radius: 50%;
    animation: spin 0.65s linear infinite;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  .result-box {
    background: rgba(108,99,255,0.05);
    border: 1px solid rgba(108,99,255,0.18);
    border-radius: 8px; padding: 12px;
    font-size: 13px; color: rgba(255,255,255,0.88);
    line-height: 1.65;
    max-height: 160px; overflow-y: auto;
    white-space: pre-wrap; word-break: break-word;
    font-family: inherit;
  }

  .result-box::-webkit-scrollbar { width: 4px; }
  .result-box::-webkit-scrollbar-track { background: transparent; }
  .result-box::-webkit-scrollbar-thumb {
    background: rgba(108,99,255,0.35);
    border-radius: 2px;
  }

  .error-box {
    background: rgba(239,68,68,0.07);
    border: 1px solid rgba(239,68,68,0.22);
    border-radius: 8px; padding: 10px 12px;
    font-size: 12px; color: #f87171;
    line-height: 1.55;
    font-family: inherit;
  }

  .unsupported-box {
    background: rgba(245,158,11,0.07);
    border: 1px solid rgba(245,158,11,0.22);
    border-radius: 8px; padding: 10px 12px;
    font-size: 12px; color: #fbbf24;
    line-height: 1.55;
    font-family: inherit;
  }

  .panel-footer {
    display: flex; gap: 8px;
    padding: 12px 16px 14px;
    border-top: 1px solid rgba(255,255,255,0.05);
    background: rgba(0,0,0,0.12);
  }

  .btn {
    flex: 1; padding: 9px 14px;
    border-radius: 9px; border: none;
    font-size: 13px; font-family: inherit;
    font-weight: 500; cursor: pointer;
    transition: all 0.12s;
    display: flex; align-items: center;
    justify-content: center; gap: 5px;
    line-height: 1;
  }

  .btn-primary {
    background: linear-gradient(135deg, #6c63ff 0%, #5a52e8 100%);
    color: #fff;
    box-shadow: 0 2px 10px rgba(108,99,255,0.35);
  }

  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(135deg, #7b73ff 0%, #6a62f8 100%);
    box-shadow: 0 4px 14px rgba(108,99,255,0.5);
    transform: translateY(-1px);
  }

  .btn-secondary {
    background: rgba(255,255,255,0.05);
    color: rgba(255,255,255,0.6);
    border: 1px solid rgba(255,255,255,0.09);
  }

  .btn-secondary:hover:not(:disabled) {
    background: rgba(255,255,255,0.09);
    color: #fff;
  }

  .btn:disabled {
    opacity: 0.38;
    cursor: not-allowed;
    transform: none !important;
    box-shadow: none !important;
  }
`;

  // src/ui/floatingMenu.ts
  var MENU_ACTIONS = [
    { id: "improve_writing", label: "Improve Writing", icon: "\u2728" },
    { id: "make_shorter", label: "Make Shorter", icon: "\u2199" },
    { id: "make_longer", label: "Make Longer", icon: "\u2197" },
    { id: "fix_grammar", label: "Fix Grammar", icon: "\u2713" },
    { id: "change_tone", label: "Change Tone", icon: "\u{1F3A8}" }
  ];
  var TONE_OPTIONS = [
    { id: "professional", label: "Professional" },
    { id: "friendly", label: "Friendly" },
    { id: "concise", label: "Concise" },
    { id: "confident", label: "Confident" }
  ];
  var FLOATING_MENU_HOST_ID = "ai-writer-menu-host";
  var FloatingMenu = class {
    constructor(onAction) {
      this.menuEl = null;
      this.toneOpen = false;
      this.onAction = onAction;
      this.host = document.createElement("div");
      this.host.id = FLOATING_MENU_HOST_ID;
      this.host.style.cssText = "position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;";
      this.shadow = this.host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = FLOATING_MENU_STYLES;
      this.shadow.appendChild(style);
      document.body.appendChild(this.host);
      log("FloatingMenu: shadow host attached");
    }
    /** Show the menu positioned above/near the selection bounding rect */
    show(selectionRect) {
      this.toneOpen = false;
      this.renderMenu();
      this.positionMenu(selectionRect);
      this.host.style.pointerEvents = "auto";
      log("FloatingMenu: shown");
    }
    hide() {
      this.menuEl?.remove();
      this.menuEl = null;
      this.host.style.pointerEvents = "none";
      log("FloatingMenu: hidden");
    }
    destroy() {
      this.hide();
      this.host.remove();
    }
    isVisible() {
      return this.menuEl !== null;
    }
    positionMenu(rect) {
      if (!this.menuEl) return;
      const menuH = this.menuEl.offsetHeight || 220;
      const menuW = this.menuEl.offsetWidth || 200;
      const margin = 10;
      let top = rect.top - menuH - 8;
      let left = rect.left;
      if (top < margin) top = rect.bottom + 8;
      if (left + menuW > window.innerWidth - margin) {
        left = window.innerWidth - menuW - margin;
      }
      if (left < margin) left = margin;
      this.menuEl.style.top = `${top}px`;
      this.menuEl.style.left = `${left}px`;
    }
    renderMenu() {
      this.menuEl?.remove();
      const menu = document.createElement("div");
      menu.className = "ai-menu";
      const header = document.createElement("div");
      header.className = "ai-menu-header";
      header.innerHTML = `
      <div class="ai-menu-logo">AI</div>
      <span class="ai-menu-title">AI Writer</span>
    `;
      menu.appendChild(header);
      for (const action of MENU_ACTIONS) {
        if (action.id === "change_tone") {
          menu.appendChild(this.buildToneSection());
        } else {
          menu.appendChild(this.buildActionBtn(action));
        }
      }
      this.menuEl = menu;
      this.shadow.appendChild(menu);
    }
    buildActionBtn(action) {
      const btn = document.createElement("button");
      btn.className = "ai-menu-btn";
      btn.innerHTML = `
      <span class="btn-icon">${action.icon}</span>
      <span class="btn-label">${action.label}</span>
    `;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onAction({ action: action.id });
        this.hide();
      });
      return btn;
    }
    buildToneSection() {
      const wrapper = document.createElement("div");
      const chevron = document.createElement("em");
      chevron.className = "chevron";
      chevron.textContent = "\u25BE";
      const toggleBtn = document.createElement("button");
      toggleBtn.className = "ai-menu-btn";
      toggleBtn.innerHTML = `
      <span class="btn-icon">\u{1F3A8}</span>
      <span class="btn-label">Change Tone</span>
    `;
      toggleBtn.appendChild(chevron);
      const submenu = document.createElement("div");
      submenu.className = "tone-submenu";
      for (const tone of TONE_OPTIONS) {
        const toneBtn = document.createElement("button");
        toneBtn.className = "tone-btn";
        toneBtn.innerHTML = `<span class="tone-dot"></span>${tone.label}`;
        toneBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.onAction({ action: "change_tone", tone: tone.id });
          this.hide();
        });
        submenu.appendChild(toneBtn);
      }
      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toneOpen = !this.toneOpen;
        submenu.classList.toggle("visible", this.toneOpen);
        chevron.classList.toggle("open", this.toneOpen);
        const rect = this.host.getBoundingClientRect();
        if (this.menuEl) this.positionMenu(rect);
      });
      wrapper.appendChild(toggleBtn);
      wrapper.appendChild(submenu);
      return wrapper;
    }
  };

  // src/types.ts
  var AI_ACTION_LABELS = {
    improve_writing: "Improve Writing",
    make_shorter: "Make Shorter",
    make_longer: "Make Longer",
    fix_grammar: "Fix Grammar",
    change_tone: "Change Tone"
  };
  var TONE_LABELS = {
    professional: "Professional",
    friendly: "Friendly",
    concise: "Concise",
    confident: "Confident"
  };
  var AIAPIError = class extends Error {
    constructor(message, code, statusCode) {
      super(message);
      this.code = code;
      this.statusCode = statusCode;
      this.name = "AIAPIError";
    }
  };

  // src/ui/aiPanel.ts
  var AI_PANEL_HOST_ID = "ai-writer-panel-host";
  var AIPanel = class {
    constructor(selectionResult, action, tone, onEvent) {
      this.panelEl = null;
      this.latestResponse = null;
      this.selectionResult = selectionResult;
      this.action = action;
      this.tone = tone;
      this.onEvent = onEvent;
      this.host = document.createElement("div");
      this.host.id = AI_PANEL_HOST_ID;
      this.shadow = this.host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = AI_PANEL_STYLES;
      this.shadow.appendChild(style);
      document.body.appendChild(this.host);
      log("AIPanel: shadow host attached");
    }
    /** Show the panel with an initial state */
    show(state) {
      this.render(state);
    }
    /** Update the panel to a new state without destroying/recreating the host */
    update(state) {
      this.render(state);
    }
    /** Returns the last successful AI response, or null */
    getLatestResponse() {
      return this.latestResponse;
    }
    destroy() {
      this.panelEl?.remove();
      this.panelEl = null;
      this.host.remove();
      log("AIPanel: destroyed");
    }
    getActionLabel() {
      const base = AI_ACTION_LABELS[this.action];
      if (this.action === "change_tone" && this.tone) {
        return `${base} \u2192 ${TONE_LABELS[this.tone]}`;
      }
      return base;
    }
    render(state) {
      if (state.status === "result") {
        this.latestResponse = state.response;
      }
      this.panelEl?.remove();
      const panel = document.createElement("div");
      panel.className = "panel";
      panel.appendChild(this.buildHeader());
      panel.appendChild(this.buildBody(state));
      panel.appendChild(this.buildFooter(state));
      this.panelEl = panel;
      this.shadow.appendChild(panel);
    }
    // ── Header ──────────────────────────────────────────────────────────────────
    buildHeader() {
      const header = document.createElement("div");
      header.className = "panel-header";
      const left = document.createElement("div");
      left.className = "header-left";
      const title = document.createElement("div");
      title.className = "panel-title";
      const badge = document.createElement("span");
      badge.className = "panel-badge";
      badge.textContent = "AI";
      title.appendChild(badge);
      title.appendChild(document.createTextNode(" Writer"));
      const actionLabel = document.createElement("div");
      actionLabel.className = "panel-action-label";
      actionLabel.textContent = this.getActionLabel();
      left.appendChild(title);
      left.appendChild(actionLabel);
      const closeBtn = document.createElement("button");
      closeBtn.className = "close-btn";
      closeBtn.textContent = "\xD7";
      closeBtn.title = "Cancel";
      closeBtn.addEventListener("click", () => this.onEvent("cancel"));
      header.appendChild(left);
      header.appendChild(closeBtn);
      return header;
    }
    // ── Body ────────────────────────────────────────────────────────────────────
    buildBody(state) {
      const body = document.createElement("div");
      body.className = "panel-body";
      const selLabel = document.createElement("div");
      selLabel.className = "section-label";
      selLabel.textContent = "Selected Text";
      const selBox = document.createElement("div");
      selBox.className = "selected-text-box";
      selBox.textContent = this.selectionResult.text;
      body.appendChild(selLabel);
      body.appendChild(selBox);
      if (state.status === "loading") {
        const loadWrap = document.createElement("div");
        loadWrap.className = "loading-state";
        const spinner = document.createElement("div");
        spinner.className = "spinner";
        loadWrap.appendChild(spinner);
        loadWrap.appendChild(document.createTextNode("Generating\u2026"));
        body.appendChild(loadWrap);
      } else if (state.status === "result") {
        const resLabel = document.createElement("div");
        resLabel.className = "section-label";
        resLabel.textContent = "AI Result";
        const resBox = document.createElement("div");
        resBox.className = "result-box";
        resBox.textContent = state.response.transformedText;
        body.appendChild(resLabel);
        body.appendChild(resBox);
      } else if (state.status === "error") {
        const errBox = document.createElement("div");
        errBox.className = "error-box";
        errBox.textContent = state.message;
        body.appendChild(errBox);
      } else if (state.status === "unsupported") {
        const box = document.createElement("div");
        box.className = "unsupported-box";
        box.textContent = state.message;
        body.appendChild(box);
      }
      return body;
    }
    // ── Footer ──────────────────────────────────────────────────────────────────
    buildFooter(state) {
      const footer = document.createElement("div");
      footer.className = "panel-footer";
      const cancelBtn = document.createElement("button");
      cancelBtn.className = "btn btn-secondary";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => this.onEvent("cancel"));
      footer.appendChild(cancelBtn);
      if (state.status === "loading") {
        const loadingBtn = document.createElement("button");
        loadingBtn.className = "btn btn-primary";
        loadingBtn.textContent = "Generating\u2026";
        loadingBtn.disabled = true;
        footer.appendChild(loadingBtn);
      } else if (state.status === "result") {
        const retryBtn = document.createElement("button");
        retryBtn.className = "btn btn-secondary";
        retryBtn.textContent = "\u21BA Retry";
        retryBtn.addEventListener("click", () => this.onEvent("retry"));
        footer.appendChild(retryBtn);
        const replaceBtn = document.createElement("button");
        replaceBtn.className = "btn btn-primary";
        replaceBtn.textContent = "\u2713 Replace";
        replaceBtn.addEventListener("click", () => this.onEvent("replace"));
        footer.appendChild(replaceBtn);
      } else if (state.status === "error") {
        const retryBtn = document.createElement("button");
        retryBtn.className = "btn btn-secondary";
        retryBtn.textContent = "\u21BA Retry";
        retryBtn.addEventListener("click", () => this.onEvent("retry"));
        footer.appendChild(retryBtn);
      }
      return footer;
    }
  };

  // src/api/client.ts
  var DEFAULT_TIMEOUT_MS = 15e3;
  var AIApiClient = class {
    constructor(config) {
      this.config = config;
    }
    /**
     * Sends the AI request to the backend.
     * Throws AIAPIError on failure.
     */
    async sendRequest(request) {
      const url = `${this.config.apiBaseUrl}/api/assistant/aiwriter`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
      try {
        log(`API Request -> ${url}`, request);
        const headers = {
          "Content-Type": "application/json"
        };
        const response = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(request),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!response.ok) {
          warn(`API Error HTTP ${response.status}`);
          if (response.status === 401) {
            throw new AIAPIError("Unauthorized. Please check your access.", "unauthorized", 401);
          } else if (response.status === 403) {
            throw new AIAPIError("Forbidden. You do not have permission to use this feature.", "forbidden", 403);
          } else if (response.status === 429) {
            throw new AIAPIError("Too many requests. Please try again later.", "rate_limited", 429);
          } else {
            throw new AIAPIError(`Server error (${response.status}). Please try again.`, "server_error", response.status);
          }
        }
        let data;
        try {
          data = await response.json();
        } catch (err) {
          throw new AIAPIError("Failed to parse response from server.", "invalid_response");
        }
        log("API Response <-", data);
        if (!data || typeof data !== "object") {
          throw new AIAPIError("Invalid response format from server.", "invalid_response");
        }
        const typedData = data;
        const transformedText = typedData["transformedText"];
        if (typeof transformedText !== "string" || !transformedText.trim()) {
          const fallbackResult = typedData["result"];
          if (typeof fallbackResult === "string" && fallbackResult.trim()) {
            return { transformedText: fallbackResult.trim() };
          }
          throw new AIAPIError("The AI returned an empty or invalid response.", "empty_response");
        }
        return {
          transformedText: transformedText.trim(),
          metadata: typedData["metadata"]
        };
      } catch (err) {
        clearTimeout(timeoutId);
        if (err instanceof AIAPIError) {
          throw err;
        }
        if (err.name === "AbortError") {
          throw new AIAPIError("The request timed out. The AI took too long to respond.", "timeout");
        }
        log("Network Error:", err);
        throw new AIAPIError("A network error occurred. Is the backend running?", "network_error");
      }
    }
  };

  // src/content/contentScript.ts
  var adapters = {
    input: inputAdapter,
    textarea: textareaAdapter,
    contenteditable: contentEditableAdapter
  };
  var ContentfulAIWriterApp = class {
    constructor() {
      this.floatingMenu = null;
      this.activePanel = null;
      this.currentSelection = null;
      this.authorized = false;
    }
    async init() {
      if (location.hostname !== "app.contentful.com") {
        return;
      }
      this.config = await getConfig();
      initLogger(this.config.debugMode);
      this.apiClient = new AIApiClient(this.config);
      log("Initializing AI Writer extension...");
      await this.runValidationGate();
      this.hookHistoryApi();
      if (this.authorized) {
        document.addEventListener("mouseup", this.onMouseUp.bind(this));
        document.addEventListener("mousedown", this.onMouseDown.bind(this));
        document.addEventListener("selectionchange", this.onSelectionChange.bind(this));
        log("AI Writer is ACTIVE \u2705");
      }
    }
    async runValidationGate() {
      const identity = extractContentfulUser();
      const result = await validateUser(this.config, identity);
      this.authorized = result.authorized;
      if (!this.authorized) {
        warn(`AI Writer validation failed: ${result.reason}. Extension will remain silent.`);
        this.destroyUI();
      } else {
        log(`User validated as ${identity?.email}`);
      }
    }
    hookHistoryApi() {
      const originalPushState = history.pushState;
      history.pushState = (...args) => {
        originalPushState.apply(history, args);
        this.runValidationGate().catch(logError);
      };
      window.addEventListener("popstate", () => {
        this.runValidationGate().catch(logError);
      });
    }
    onMouseUp() {
      if (!this.authorized) return;
      setTimeout(() => {
        if (this.activePanel) return;
        const sel = detectSelection();
        if (!sel) {
          this.floatingMenu?.hide();
          return;
        }
        const rect = getSelectionRect();
        if (!rect) {
          this.floatingMenu?.hide();
          return;
        }
        this.currentSelection = sel;
        if (!this.floatingMenu) {
          this.floatingMenu = new FloatingMenu((e) => {
            this.handleActionSelected(e.action, e.tone);
          });
        }
        this.floatingMenu.show(rect);
      }, 20);
    }
    onMouseDown(e) {
      if (!this.authorized) return;
      if (this.floatingMenu && this.floatingMenu.isVisible()) {
        const target = e.target;
        if (target?.id !== "ai-writer-menu-host" && target?.id !== "ai-writer-panel-host") {
          this.floatingMenu.hide();
        }
      }
    }
    onSelectionChange() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        if (this.floatingMenu && this.floatingMenu.isVisible()) {
          this.floatingMenu.hide();
        }
      }
    }
    async handleActionSelected(action, tone) {
      if (!this.currentSelection) return;
      log(`Action selected: ${action} (tone: ${tone})`);
      this.floatingMenu?.hide();
      if (this.activePanel) {
        this.activePanel.destroy();
      }
      const selResult = this.currentSelection;
      this.activePanel = new AIPanel(
        selResult,
        action,
        tone,
        (event) => {
          if (event === "cancel") {
            this.destroyUI();
          } else if (event === "replace") {
            this.performReplacement();
          } else if (event === "retry") {
            this.executeAIRequest(selResult, action, tone);
          }
        }
      );
      await this.executeAIRequest(selResult, action, tone);
    }
    async executeAIRequest(sel, action, tone) {
      if (!this.activePanel) return;
      this.activePanel.show({ status: "loading" });
      try {
        const req = {
          selectedText: sel.text,
          action,
          tone,
          pageContext: extractPageContext(),
          fieldContext: extractFieldContext(sel),
          userIdentity: extractContentfulUser(),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        };
        const response = await this.apiClient.sendRequest(req);
        this.activePanel.update({ status: "result", response });
      } catch (err) {
        logError("AI Request failed", err);
        this.activePanel.update({ status: "error", message: err.message || "Unknown error occurred." });
      }
    }
    performReplacement() {
      if (!this.activePanel || !this.currentSelection) return;
      const response = this.activePanel.getLatestResponse();
      if (!response || !response.transformedText) {
        warn("No valid AI response to replace with");
        return;
      }
      const sel = this.currentSelection;
      const adapter = adapters[sel.editableType];
      if (!adapter) {
        warn(`No adapter found for type: ${sel.editableType}`);
        this.activePanel.update({ status: "unsupported", message: `Replacing text in a ${sel.editableType} field is not supported.` });
        return;
      }
      const success = adapter.replace(
        sel.editableEl,
        response.transformedText,
        sel.savedRange,
        sel.selectionStart,
        sel.selectionEnd
      );
      if (success) {
        this.destroyUI();
      } else {
        this.activePanel.update({ status: "unsupported", message: "Failed to safely replace text. The content may have changed or the field type is restricted." });
      }
    }
    destroyUI() {
      this.floatingMenu?.hide();
      this.activePanel?.destroy();
      this.activePanel = null;
      this.currentSelection = null;
    }
  };
  var app = new ContentfulAIWriterApp();
  app.init().catch((err) => logError("Fatal error initializing AI Writer", err));
})();
