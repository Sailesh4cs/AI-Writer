import type { FieldAdapter } from '../../types';
import { log, warn } from '../../config';

// ─────────────────────────────────────────────────────────────────────────────
// Input Field Adapter  (<input type="text|search|url|email|…">)
//
// Uses selectionStart / selectionEnd for both reading and replacing the
// selected text. After mutation, dispatches 'input' and 'change' events so
// React / Contentful's state management picks up the change.
// ─────────────────────────────────────────────────────────────────────────────

export const inputAdapter: FieldAdapter = {
  editableType: 'input',

  getSelectionText(el: HTMLElement): string | null {
    const input = el as HTMLInputElement;
    const start = input.selectionStart;
    const end   = input.selectionEnd;
    if (start === null || end === null || start === end) return null;
    return input.value.slice(start, end) || null;
  },

  replace(
    el: HTMLElement,
    newText: string,
    _savedRange?: Range | null,
    selectionStart?: number,
    selectionEnd?: number
  ): boolean {
    const input = el as HTMLInputElement;

    if (selectionStart === undefined || selectionEnd === undefined) {
      warn('inputAdapter.replace: selectionStart/End missing — cannot replace');
      return false;
    }

    if (selectionStart > input.value.length || selectionEnd > input.value.length) {
      warn('inputAdapter.replace: indices out of bounds — field content may have changed');
      return false;
    }

    const before = input.value.slice(0, selectionStart);
    const after  = input.value.slice(selectionEnd);
    input.value  = before + newText + after;

    // Move cursor to end of the inserted text
    const cursor = selectionStart + newText.length;
    input.setSelectionRange(cursor, cursor);

    // Notify React/frameworks of the programmatic change
    input.dispatchEvent(new Event('input',  { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    log(`inputAdapter: replaced [${selectionStart}:${selectionEnd}] → "${newText.slice(0, 40)}"`);
    return true;
  },
};
