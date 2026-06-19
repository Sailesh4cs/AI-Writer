// ─────────────────────────────────────────────────────────────────────────────
// Shadow DOM Styles
//
// All UI is rendered inside Shadow DOM so these styles are completely isolated
// from Contentful's own CSS. No class names can leak in either direction.
// ─────────────────────────────────────────────────────────────────────────────

export const FLOATING_MENU_STYLES = `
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

export const AI_PANEL_STYLES = `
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
