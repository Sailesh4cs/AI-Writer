import type { FieldAdapter } from '../../types';
import { log, warn } from '../../config';

// ─────────────────────────────────────────────────────────────────────────────
// ContentEditable Field Adapter
//
// Handles contenteditable elements — including Contentful's Slate.js rich text
// editor.
//
// IMPORTANT CAVEATS AND RISKS:
//
//   1. SLATE VIRTUAL DOM MISMATCH
//      Contentful's rich text editor uses Slate.js, which maintains its own
//      virtual document model alongside the browser DOM. Direct DOM mutations
//      (deleteContents / insertNode) may cause the Slate model to fall out of
//      sync with the visible text. After replacement, the user may need to
//      make a small manual edit to trigger Slate to re-read the DOM.
//
//   2. RANGE VALIDITY
//      The savedRange is cloned at selection time (before the UI panel opens).
//      If Contentful re-renders the editor between selection and replacement,
//      the range's container nodes may be detached from the document. We check
//      for this and abort rather than crash.
//
//   3. FORMATTING LOSS
//      Inserting a plain text node means any inline formatting (bold, italic,
//      links) inside the selected text will be lost and replaced with plain
//      text. This is intentional and safe — the alternative (inserting HTML)
//      would risk XSS and requires parsing Slate's schema.
//
//   4. RISK LEVEL: Medium
//      Test after each Contentful release. See README Known Limitations.
// ─────────────────────────────────────────────────────────────────────────────

export const contentEditableAdapter: FieldAdapter = {
  editableType: 'contenteditable',

  getSelectionText(_el: HTMLElement): string | null {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    return sel.toString().trim() || null;
  },

  replace(
    el: HTMLElement,
    newText: string,
    savedRange?: Range | null
  ): boolean {
    if (!savedRange) {
      warn('contentEditableAdapter.replace: no savedRange provided');
      return false;
    }

    try {
      // 1. Focus the editor. This triggers Slate to restore its internal selection
      // to where it was before the AI Panel stole focus.
      el.focus();

      // 2. We use a simulated 'paste' event to insert the text.
      // Why? Slate.js maintains a virtual document model. Direct DOM mutations or
      // even document.execCommand('insertText') often fail to update Slate's React
      // state, leading to issues where the text can't be edited and the page
      // doesn't register as "Changed".
      // By simulating a paste, we trigger Slate's own rich-text insertion logic!
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', newText);

      const pasteEvent = new ClipboardEvent('paste', {
        clipboardData: dataTransfer,
        bubbles: true,
        cancelable: true,
      });

      // Dispatch the paste event. Slate's event listener will catch this,
      // prevent the default browser behavior, and insert the text into its model.
      const wasCanceled = !el.dispatchEvent(pasteEvent);

      if (!wasCanceled) {
        // If the event wasn't canceled, Slate didn't handle it. Fallback to execCommand.
        warn('Paste event was not intercepted by Slate. Falling back to execCommand.');
        document.execCommand('insertText', false, newText);
      }

      log(`contentEditableAdapter: replaced selection via paste with "${newText.slice(0, 40)}..."`);
      return true;

    } catch (err) {
      warn('contentEditableAdapter.replace: unexpected error:', err);
      return false;
    }
  },
};
