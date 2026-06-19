import type { ExtensionConfig, SelectionResult, AIRequest, FieldAdapter } from '../types';
import { getConfig, initLogger, log, warn, logError } from '../config';
import { extractContentfulUser } from '../auth/sessionExtractor';
import { validateUser } from '../auth/userValidator';
import { detectSelection, getSelectionRect } from './selection';
import { extractPageContext, extractFieldContext } from './contextExtractor';
import { inputAdapter } from './fieldAdapters/inputAdapter';
import { textareaAdapter } from './fieldAdapters/textareaAdapter';
import { contentEditableAdapter } from './fieldAdapters/contentEditableAdapter';
import { FloatingMenu } from '../ui/floatingMenu';
import { AIPanel } from '../ui/aiPanel';
import { AIApiClient } from '../api/client';

// ─────────────────────────────────────────────────────────────────────────────
// Main Content Script
//
// Injected into app.contentful.com. Orchestrates the validation gate, DOM
// event listeners, and AI workflow.
// ─────────────────────────────────────────────────────────────────────────────

const adapters: Record<string, FieldAdapter> = {
  input: inputAdapter,
  textarea: textareaAdapter,
  contenteditable: contentEditableAdapter,
};

class ContentfulAIWriterApp {
  private config!: ExtensionConfig;
  private apiClient!: AIApiClient;
  private floatingMenu: FloatingMenu | null = null;
  private activePanel: AIPanel | null = null;
  private currentSelection: SelectionResult | null = null;
  private authorized = false;
  private listenersRegistered = false;

  async init() {
    // 1. Runtime Hostname Guard
    if (location.hostname !== 'app.contentful.com') {
      return; // Silent fail-fast
    }

    // 2. Load config
    this.config = await getConfig();
    initLogger(this.config.debugMode);
    this.apiClient = new AIApiClient(this.config);

    log('Initializing AI Writer extension...');

    // 3. User Validation Gate (retries on no_session up to 3×)
    await this.runValidationGate();

    // 4. Hook into SPA navigation to re-validate
    this.hookHistoryApi();
  }

  private async runValidationGate(attempt = 1) {
    const MAX_ATTEMPTS = 3;
    const RETRY_DELAY_MS = 2000;

    const identity = extractContentfulUser();
    const result = await validateUser(this.config, identity);

    this.authorized = result.authorized;

    if (!this.authorized) {
      // If we have no session yet, retry — Contentful SPA may not have
      // written the Auth0 token to localStorage yet on first load
      if (result.reason === 'no_session' && attempt < MAX_ATTEMPTS) {
        warn(`Validation attempt ${attempt} failed (no_session). Retrying in ${RETRY_DELAY_MS}ms...`);
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
        return this.runValidationGate(attempt + 1);
      }

      warn(`AI Writer validation failed: ${result.reason}. Extension will remain silent.`);

      // If we were previously active, tear down UI
      this.destroyUI();
      return;
    }

    log(`User validated as: ${identity?.email ?? 'dev@localhost'} ✅`);

    // Register listeners only once
    if (!this.listenersRegistered) {
      document.addEventListener('mouseup', this.onMouseUp.bind(this));
      document.addEventListener('mousedown', this.onMouseDown.bind(this));
      document.addEventListener('selectionchange', this.onSelectionChange.bind(this));
      this.listenersRegistered = true;
      log('AI Writer is ACTIVE ✅');
    }
  }

  private hookHistoryApi() {
    // Contentful uses pushState for SPA navigation. We re-validate on route changes.
    const originalPushState = history.pushState;
    history.pushState = (...args) => {
      originalPushState.apply(history, args);
      // Run async, don't block navigation
      this.runValidationGate().catch(logError);
    };

    window.addEventListener('popstate', () => {
      this.runValidationGate().catch(logError);
    });
  }

  private onMouseUp() {
    if (!this.authorized) return;

    // Small delay to let browser finish selection updates
    setTimeout(() => {
      if (this.activePanel) return; // Don't show menu if panel is already open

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

  private onMouseDown(e: MouseEvent) {
    if (!this.authorized) return;

    // Close floating menu on click outside
    if (this.floatingMenu && this.floatingMenu.isVisible()) {
      const target = e.target as HTMLElement | null;
      // Shadow DOM encapsulated, so we just check if they clicked our host
      if (target?.id !== 'ai-writer-menu-host' && target?.id !== 'ai-writer-panel-host') {
         this.floatingMenu.hide();
      }
    }
  }

  private onSelectionChange() {
    // Hide menu immediately if selection is cleared
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      if (this.floatingMenu && this.floatingMenu.isVisible()) {
         this.floatingMenu.hide();
      }
    }
  }

  private async handleActionSelected(action: string, tone?: string) {
    if (!this.currentSelection) return;

    log(`Action selected: ${action} (tone: ${tone})`);

    // Hide menu, show panel
    this.floatingMenu?.hide();

    if (this.activePanel) {
      this.activePanel.destroy();
    }

    const selResult = this.currentSelection;

    this.activePanel = new AIPanel(
      selResult,
      action as any,
      tone as any,
      (event) => {
        if (event === 'cancel') {
          this.destroyUI();
        } else if (event === 'replace') {
          this.performReplacement();
        } else if (event === 'retry') {
          this.executeAIRequest(selResult, action as any, tone as any);
        }
      }
    );

    await this.executeAIRequest(selResult, action as any, tone as any);
  }

  private async executeAIRequest(sel: SelectionResult, action: string, tone?: string) {
    if (!this.activePanel) return;
    this.activePanel.show({ status: 'loading' });

    try {
      const req: AIRequest = {
        selectedText: sel.text,
        action: action as any,
        tone: tone as any,
        pageContext: extractPageContext(),
        fieldContext: extractFieldContext(sel),
        userIdentity: extractContentfulUser(),
        timestamp: new Date().toISOString()
      };

      const response = await this.apiClient.sendRequest(req);
      
      this.activePanel.update({ status: 'result', response });

    } catch (err: any) {
      logError('AI Request failed', err);
      this.activePanel.update({ status: 'error', message: err.message || 'Unknown error occurred.' });
    }
  }

  private performReplacement() {
    if (!this.activePanel || !this.currentSelection) return;

    const response = this.activePanel.getLatestResponse();
    if (!response || !response.transformedText) {
      warn('No valid AI response to replace with');
      return;
    }

    const sel = this.currentSelection;
    const adapter = adapters[sel.editableType];

    if (!adapter) {
      warn(`No adapter found for type: ${sel.editableType}`);
      this.activePanel.update({ status: 'unsupported', message: `Replacing text in a ${sel.editableType} field is not supported.` });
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
      this.activePanel.update({ status: 'unsupported', message: 'Failed to safely replace text. The content may have changed or the field type is restricted.' });
    }
  }

  private destroyUI() {
    this.floatingMenu?.hide();
    this.activePanel?.destroy();
    this.activePanel = null;
    this.currentSelection = null;
  }
}

// Boot the extension
const app = new ContentfulAIWriterApp();
app.init().catch(err => logError('Fatal error initializing AI Writer', err));
