import type { ExtensionConfig } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Extension Configuration
//
// Config is persisted in chrome.storage.sync so it follows the user across
// Chrome profiles/devices.
//
// SECURITY NOTE: No API keys or AI provider secrets are stored here.
// The apiBaseUrl points to your own backend, which holds all credentials.
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULTS: ExtensionConfig = {
  // apiBaseUrl: 'http://localhost:7024',
  apiBaseUrl: 'https://func-ingka-ai-integration-api-test-a7cvgdhkexeda6gk.westeurope-01.azurewebsites.net',
  debugMode: false,
};

const STORAGE_KEY = 'ai_writer_cfg_v1';

export async function getConfig(): Promise<ExtensionConfig> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(STORAGE_KEY, (data) => {
      const stored = data[STORAGE_KEY] as Partial<ExtensionConfig> | undefined;
      resolve({ ...DEFAULTS, ...(stored ?? {}) });
    });
  });
}

export async function setConfig(partial: Partial<ExtensionConfig>): Promise<void> {
  const current = await getConfig();
  const merged: ExtensionConfig = { ...current, ...partial };
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [STORAGE_KEY]: merged }, resolve);
  });
}

// ─── Debug Logger ─────────────────────────────────────────────────────────────

let _debugEnabled = true; // Temporary override for troubleshooting
const PREFIX = '[AI Writer]';

export function initLogger(debugMode: boolean): void {
  // _debugEnabled = debugMode; // Ignored for now, always log
}

/** Verbose logging — only emitted when debugMode is on */
export function log(message: string, ...args: unknown[]): void {
  if (_debugEnabled) {
    console.log(`${PREFIX} ${message}`, ...args);
  }
}

/** Warning — only emitted when debugMode is on */
export function warn(message: string, ...args: unknown[]): void {
  if (_debugEnabled) {
    console.warn(`${PREFIX} ⚠ ${message}`, ...args);
  }
}

/** Error — always emitted regardless of debugMode */
export function logError(message: string, ...args: unknown[]): void {
  console.error(`${PREFIX} ✖ ${message}`, ...args);
}
