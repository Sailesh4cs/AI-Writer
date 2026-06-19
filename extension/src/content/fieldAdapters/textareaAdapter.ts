import type { FieldAdapter } from '../../types';
import { log, warn } from '../../config';

// ─────────────────────────────────────────────────────────────────────────────
// Textarea Field Adapter  (<textarea>)
//
// Identical pattern to inputAdapter but targets HTMLTextAreaElement.
// Uses selectionStart / selectionEnd for safe range-based replacement.
// ─────────────────────────────────────────────────────────────────────────────

export const textareaAdapter: FieldAdapter = {
  editableType: 'textarea',

  getSelectionText(el: HTMLElement): string | null {
    const ta = el as HTMLTextAreaElement;
    const start = ta.selectionStart;
    const end   = ta.selectionEnd;
    if (start === null || end === null || start === end) return null;
    return ta.value.slice(start, end) || null;
  },

  replace(
    el: HTMLElement,
    newText: string,
    _savedRange?: Range | null,
    selectionStart?: number,
    selectionEnd?: number
  ): boolean {
    const ta = el as HTMLTextAreaElement;

    if (selectionStart === undefined || selectionEnd === undefined) {
      warn('textareaAdapter.replace: selectionStart/End missing — cannot replace');
      return false;
    }

    if (selectionStart > ta.value.length || selectionEnd > ta.value.length) {
      warn('textareaAdapter.replace: indices out of bounds — field content may have changed');
      return false;
    }

    const before = ta.value.slice(0, selectionStart);
    const after  = ta.value.slice(selectionEnd);
    ta.value     = before + newText + after;

    const cursor = selectionStart + newText.length;
    ta.setSelectionRange(cursor, cursor);

    ta.dispatchEvent(new Event('input',  { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));

    log(`textareaAdapter: replaced [${selectionStart}:${selectionEnd}] → "${newText.slice(0, 40)}"`);
    return true;
  },
};
