import type { AIAction, ToneOption, AIResponse, SelectionResult } from '../types';
import { AI_ACTION_LABELS, TONE_LABELS } from '../types';
import { AI_PANEL_STYLES } from './styles';
import { log } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// AI Panel
//
// Fixed bottom-right panel rendered in Shadow DOM. Shows:
//   • Selected text preview
//   • Loading / Result / Error states
//   • Replace / Retry / Cancel buttons
//
// SECURITY: All AI response text is inserted via textContent — never innerHTML.
//           This prevents XSS regardless of what the backend returns.
// ─────────────────────────────────────────────────────────────────────────────

export type PanelEventType = 'replace' | 'retry' | 'cancel';
export type PanelEventHandler = (event: PanelEventType) => void;

export type PanelState =
  | { status: 'loading' }
  | { status: 'result';      response: AIResponse }
  | { status: 'error';       message: string }
  | { status: 'unsupported'; message: string };

export const AI_PANEL_HOST_ID = 'ai-writer-panel-host';

export class AIPanel {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private panelEl: HTMLDivElement | null = null;
  private latestResponse: AIResponse | null = null;

  private readonly selectionResult: SelectionResult;
  private readonly action: AIAction;
  private readonly tone: ToneOption | undefined;
  private readonly onEvent: PanelEventHandler;

  constructor(
    selectionResult: SelectionResult,
    action: AIAction,
    tone: ToneOption | undefined,
    onEvent: PanelEventHandler
  ) {
    this.selectionResult = selectionResult;
    this.action          = action;
    this.tone            = tone;
    this.onEvent         = onEvent;

    this.host = document.createElement('div');
    this.host.id = AI_PANEL_HOST_ID;
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = AI_PANEL_STYLES;
    this.shadow.appendChild(style);

    document.body.appendChild(this.host);
    log('AIPanel: shadow host attached');
  }

  /** Show the panel with an initial state */
  show(state: PanelState): void {
    this.render(state);
  }

  /** Update the panel to a new state without destroying/recreating the host */
  update(state: PanelState): void {
    this.render(state);
  }

  /** Returns the last successful AI response, or null */
  getLatestResponse(): AIResponse | null {
    return this.latestResponse;
  }

  destroy(): void {
    this.panelEl?.remove();
    this.panelEl = null;
    this.host.remove();
    log('AIPanel: destroyed');
  }

  private getActionLabel(): string {
    const base = AI_ACTION_LABELS[this.action];
    if (this.action === 'change_tone' && this.tone) {
      return `${base} → ${TONE_LABELS[this.tone]}`;
    }
    return base;
  }

  private render(state: PanelState): void {
    // Track the latest successful response so contentScript can access it
    if (state.status === 'result') {
      this.latestResponse = state.response;
    }

    // Remove existing panel from shadow root
    this.panelEl?.remove();

    const panel = document.createElement('div');
    panel.className = 'panel';

    panel.appendChild(this.buildHeader());
    panel.appendChild(this.buildBody(state));
    panel.appendChild(this.buildFooter(state));

    this.panelEl = panel;
    this.shadow.appendChild(panel);
  }

  // ── Header ──────────────────────────────────────────────────────────────────

  private buildHeader(): HTMLElement {
    const header = document.createElement('div');
    header.className = 'panel-header';

    const left = document.createElement('div');
    left.className = 'header-left';

    const title = document.createElement('div');
    title.className = 'panel-title';
    const badge = document.createElement('span');
    badge.className = 'panel-badge';
    badge.textContent = 'AI';
    title.appendChild(badge);
    title.appendChild(document.createTextNode(' Writer'));

    const actionLabel = document.createElement('div');
    actionLabel.className = 'panel-action-label';
    actionLabel.textContent = this.getActionLabel();

    left.appendChild(title);
    left.appendChild(actionLabel);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Cancel';
    closeBtn.addEventListener('click', () => this.onEvent('cancel'));

    header.appendChild(left);
    header.appendChild(closeBtn);
    return header;
  }

  // ── Body ────────────────────────────────────────────────────────────────────

  private buildBody(state: PanelState): HTMLElement {
    const body = document.createElement('div');
    body.className = 'panel-body';

    // Selected text preview
    const selLabel = document.createElement('div');
    selLabel.className = 'section-label';
    selLabel.textContent = 'Selected Text';

    const selBox = document.createElement('div');
    selBox.className = 'selected-text-box';
    selBox.textContent = this.selectionResult.text; // textContent = safe

    body.appendChild(selLabel);
    body.appendChild(selBox);

    // State-specific content
    if (state.status === 'loading') {
      const loadWrap = document.createElement('div');
      loadWrap.className = 'loading-state';
      const spinner = document.createElement('div');
      spinner.className = 'spinner';
      loadWrap.appendChild(spinner);
      loadWrap.appendChild(document.createTextNode('Generating…'));
      body.appendChild(loadWrap);

    } else if (state.status === 'result') {
      const resLabel = document.createElement('div');
      resLabel.className = 'section-label';
      resLabel.textContent = 'AI Result';

      const resBox = document.createElement('div');
      resBox.className = 'result-box';
      // SECURITY: textContent only — API response cannot inject HTML/scripts
      resBox.textContent = state.response.transformedText;

      body.appendChild(resLabel);
      body.appendChild(resBox);

    } else if (state.status === 'error') {
      const errBox = document.createElement('div');
      errBox.className = 'error-box';
      errBox.textContent = state.message;
      body.appendChild(errBox);

    } else if (state.status === 'unsupported') {
      const box = document.createElement('div');
      box.className = 'unsupported-box';
      box.textContent = state.message;
      body.appendChild(box);
    }

    return body;
  }

  // ── Footer ──────────────────────────────────────────────────────────────────

  private buildFooter(state: PanelState): HTMLElement {
    const footer = document.createElement('div');
    footer.className = 'panel-footer';

    // Cancel is always shown
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => this.onEvent('cancel'));
    footer.appendChild(cancelBtn);

    if (state.status === 'loading') {
      const loadingBtn = document.createElement('button');
      loadingBtn.className = 'btn btn-primary';
      loadingBtn.textContent = 'Generating…';
      loadingBtn.disabled = true;
      footer.appendChild(loadingBtn);

    } else if (state.status === 'result') {
      const retryBtn = document.createElement('button');
      retryBtn.className = 'btn btn-secondary';
      retryBtn.textContent = '↺ Retry';
      retryBtn.addEventListener('click', () => this.onEvent('retry'));
      footer.appendChild(retryBtn);

      const replaceBtn = document.createElement('button');
      replaceBtn.className = 'btn btn-primary';
      replaceBtn.textContent = '✓ Replace';
      replaceBtn.addEventListener('click', () => this.onEvent('replace'));
      footer.appendChild(replaceBtn);

    } else if (state.status === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.className = 'btn btn-secondary';
      retryBtn.textContent = '↺ Retry';
      retryBtn.addEventListener('click', () => this.onEvent('retry'));
      footer.appendChild(retryBtn);
    }

    return footer;
  }
}
