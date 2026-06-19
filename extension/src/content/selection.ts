import type { SelectionResult, EditableType } from '../types';
import { log, warn } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// Selection Detection Utilities
//
// Reads window.getSelection() and determines whether the selection is:
//   1. Non-empty / non-whitespace
//   2. Inside a supported editable field (input, textarea, contenteditable)
//
// DOM HEURISTICS:
//   Contentful's rich text editor is a Slate.js contenteditable div.
//   Short text and symbol fields are <input type="text">.
//   Long text fields may be <textarea> or contenteditable.
//   These heuristics may need updating if Contentful changes its DOM structure.
// ─────────────────────────────────────────────────────────────────────────────

/** Input types we support (excludes checkbox, radio, file, etc.) */
const SUPPORTED_INPUT_TYPES = new Set([
  'text', 'search', 'url', 'email', 'password', 'tel', 'number',
]);

/** Classify a DOM element as an editable type */
export function classifyEditable(el: Element): EditableType {
  const tag = el.tagName.toLowerCase();

  if (tag === 'textarea') return 'textarea';

  if (tag === 'input') {
    const type = ((el as HTMLInputElement).type ?? 'text').toLowerCase();
    return SUPPORTED_INPUT_TYPES.has(type) ? 'input' : 'unsupported';
  }

  if ((el as HTMLElement).isContentEditable) {
    // Exclude our own shadow DOM hosts from being classified as editable
    if (
      (el as HTMLElement).id === 'ai-writer-menu-host' ||
      (el as HTMLElement).id === 'ai-writer-panel-host'
    ) {
      return 'unsupported';
    }
    return 'contenteditable';
  }

  return 'unsupported';
}

/**
 * Walks up the DOM from startNode to find the nearest supported editable
 * element that contains the selection anchor.
 *
 * Stops at document.body to avoid walking out of the page.
 * Returns null if no supported editable is found.
 */
function findNearestEditable(node: Node): HTMLElement | null {
  let current: Node | null = node;

  while (current && current !== document.body && current !== document.documentElement) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      const type = classifyEditable(current as Element);
      if (type !== 'unsupported') {
        return current as HTMLElement;
      }
    }
    current = current.parentNode;
  }

  return null;
}

/**
 * Reads the current browser selection and validates it for AI Writer use.
 *
 * Returns a SelectionResult when:
 *   - The selection is non-empty and non-whitespace
 *   - The selection is inside a supported editable element
 *
 * Returns null in all other cases (outside editable, empty selection, etc.)
 */
export function detectSelection(): SelectionResult | null {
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
    warn('Selection has no anchor node');
    return null;
  }

  const editableEl = findNearestEditable(anchorNode);

  if (!editableEl) {
    // Selection is outside any editable field — do not show the menu
    return null;
  }

  const editableType = classifyEditable(editableEl);

  if (editableType === 'unsupported') {
    return null;
  }

  log(`Selection: "${text.slice(0, 50)}${text.length > 50 ? '…' : ''}" in [${editableType}]`);

  const result: SelectionResult = {
    text,
    // Clone the Range now, before any UI renders and potentially clears selection
    savedRange: editableType === 'contenteditable'
      ? sel.getRangeAt(0).cloneRange()
      : null,
    anchorNode,
    editableEl,
    editableType,
  };

  // Capture selection indices for input/textarea immediately
  if (editableType === 'input' || editableType === 'textarea') {
    const inputEl = editableEl as HTMLInputElement | HTMLTextAreaElement;
    result.selectionStart = inputEl.selectionStart ?? undefined;
    result.selectionEnd = inputEl.selectionEnd ?? undefined;
  }

  return result;
}

/**
 * Returns the bounding DOMRect of the current selection for positioning
 * the floating menu. Returns null if there is no valid selection.
 */
export function getSelectionRect(): DOMRect | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  // A zero-sized rect means the selection is not visible
  if (rect.width === 0 && rect.height === 0) return null;

  return rect;
}
