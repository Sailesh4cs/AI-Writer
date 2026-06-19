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
    savedRange?: Range | null,
    _selectionStart?: number,
    _selectionEnd?: number
  ): boolean {
    if (!savedRange) {
      warn('contentEditableAdapter.replace: no savedRange provided — aborting');
      return false;
    }

    // Guard: verify the saved range is still attached to the live document.
    // If Contentful re-rendered the editor since selection was made, the
    // range's nodes will be detached and we must not proceed.
    if (!document.body.contains(savedRange.commonAncestorContainer)) {
      warn('contentEditableAdapter.replace: savedRange nodes are detached from document — aborting');
      return false;
    }

    // Guard: verify the range is still within our target editor element
    if (!el.contains(savedRange.commonAncestorContainer)) {
      warn('contentEditableAdapter.replace: savedRange is outside the editor element — aborting');
      return false;
    }

    try {
      // Focus the editor so that DOM mutations are recognized by Slate
      el.focus();

      // Restore the saved selection
      const sel = window.getSelection();
      if (!sel) {
        warn('contentEditableAdapter.replace: window.getSelection() returned null');
        return false;
      }

      sel.removeAllRanges();
      sel.addRange(savedRange);

      // Delete the selected content and insert a plain text node.
      // SECURITY: createTextNode is safe — content is set as text, not HTML.
      // XSS injection from the API response is impossible via this path.
      savedRange.deleteContents();
      const textNode = document.createTextNode(newText);
      savedRange.insertNode(textNode);

      // Collapse selection to end of inserted text
      savedRange.setStartAfter(textNode);
      savedRange.setEndAfter(textNode);
      sel.removeAllRanges();
      sel.addRange(savedRange);

      // Normalize merges adjacent text nodes — helps Slate re-parse the model
      el.normalize();

      // Dispatch InputEvent — Slate and React listen via MutationObserver,
      // but the InputEvent can trigger additional re-sync paths.
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: newText,
      }));

      log(`contentEditableAdapter: replaced selection with "${newText.slice(0, 40)}"`);
      return true;

    } catch (err) {
      warn('contentEditableAdapter.replace: unexpected error during replacement:', err);
      return false;
    }
  },
};
