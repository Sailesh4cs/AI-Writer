// ─────────────────────────────────────────────────────────────────────────────
// Core TypeScript types for the Contentful AI Writer extension.
// All modules import from here — no circular type dependencies.
// ─────────────────────────────────────────────────────────────────────────────

// ── AI Action ─────────────────────────────────────────────────────────────────

export type AIAction =
  | 'improve_writing'
  | 'make_shorter'
  | 'make_longer'
  | 'fix_grammar'
  | 'change_tone';

export const AI_ACTION_LABELS: Record<AIAction, string> = {
  improve_writing: 'Improve Writing',
  make_shorter: 'Make Shorter',
  make_longer: 'Make Longer',
  fix_grammar: 'Fix Grammar',
  change_tone: 'Change Tone',
};

export type ToneOption = 'professional' | 'friendly' | 'concise' | 'confident';

export const TONE_LABELS: Record<ToneOption, string> = {
  professional: 'Professional',
  friendly: 'Friendly',
  concise: 'Concise',
  confident: 'Confident',
};

// ── Editable Field Type ───────────────────────────────────────────────────────

export type EditableType =
  | 'input'
  | 'textarea'
  | 'contenteditable'
  | 'unsupported';

// ── User Identity ─────────────────────────────────────────────────────────────

export interface UserIdentity {
  /** User's email extracted from the Contentful Auth0 session */
  email: string;
  /** Display name from Auth0 (may be undefined) */
  name?: string;
  /** Auth0 subject identifier (auth0|...) */
  sub?: string;
}

// ── Validation ────────────────────────────────────────────────────────────────

export interface ValidationResult {
  authorized: boolean;
  userId?: string;
  displayName?: string;
  role?: string;
  /** Populated when authorized === false */
  reason?: string;
}

// ── Selection ─────────────────────────────────────────────────────────────────

export interface SelectionResult {
  /** Trimmed selected text */
  text: string;
  /**
   * Cloned Range — only populated for contenteditable fields.
   * Stored before opening the AI panel so it can be restored for replacement.
   */
  savedRange: Range | null;
  anchorNode: Node | null;
  editableEl: HTMLElement;
  editableType: EditableType;
  /** For input/textarea: character index of selection start */
  selectionStart?: number;
  /** For input/textarea: character index of selection end */
  selectionEnd?: number;
}

// ── Context ───────────────────────────────────────────────────────────────────

export interface PageContext {
  url: string;
  hostname: string;
  title: string;
  /** Best-effort: extracted from URL /entries/<id> — may be null */
  entryId: string | null;
  /** Best-effort: extracted from URL or DOM — may be null */
  contentTypeId: string | null;
}

export interface FieldContext {
  /** Label from nearest <label> or aria-label, or null */
  fieldLabel: string | null;
  fieldId: string | null;
  fieldName: string | null;
  /** Locale code detected from DOM, or null */
  locale: string | null;
  editableType: EditableType;
}

// ── API ───────────────────────────────────────────────────────────────────────

export interface AIRequest {
  selectedText: string;
  action: AIAction;
  tone?: ToneOption;
  pageContext: PageContext;
  fieldContext: FieldContext;
  /**
   * May be null if session extraction failed.
   * The backend is responsible for deciding how to handle anonymous requests.
   */
  userIdentity: UserIdentity | null;
  /** ISO 8601 timestamp */
  timestamp: string;
}

export interface AIResponse {
  transformedText: string;
  metadata?: {
    model?: string;
    tokensUsed?: number;
    action?: string;
  };
}

// ── Extension Config ──────────────────────────────────────────────────────────

export interface ExtensionConfig {
  /** Base URL of the backend, e.g. http://localhost:7024. No trailing slash. */
  apiBaseUrl: string;
  /** When true, verbose logs are written to the browser console */
  debugMode: boolean;
}

// ── Field Adapter ─────────────────────────────────────────────────────────────

export interface FieldAdapter {
  editableType: EditableType;
  /**
   * Returns the currently selected text inside the element, or null if
   * nothing meaningful is selected.
   */
  getSelectionText(el: HTMLElement): string | null;
  /**
   * Replaces the selected text with newText.
   * @returns true if replacement was performed, false if it could not be done safely.
   */
  replace(
    el: HTMLElement,
    newText: string,
    savedRange?: Range | null,
    selectionStart?: number,
    selectionEnd?: number
  ): boolean;
}

// ── UI Events ─────────────────────────────────────────────────────────────────

export interface ActionSelectedEvent {
  action: AIAction;
  tone?: ToneOption;
}

// ── API Error ─────────────────────────────────────────────────────────────────

export type APIErrorCode =
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'server_error'
  | 'network_error'
  | 'invalid_response'
  | 'empty_response';

export class AIAPIError extends Error {
  constructor(
    message: string,
    public readonly code: APIErrorCode,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'AIAPIError';
  }
}
