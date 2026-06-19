import type { FieldContext, PageContext, SelectionResult } from '../types';
import { log } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// Context Extractor
//
// Best-effort extraction of page and field metadata from the Contentful DOM.
// ALL values may be null — never throw if a heuristic fails.
//
// DOM ASSUMPTIONS (heuristics that may change with Contentful releases):
//   - Entry ID appears in URL as /entries/<id>
//   - Content type ID appears in URL as /content-types/<id>  or /spaces/<sp>/content_types/<id>
//   - Field labels are <label> elements or [data-test-id="field-label"] elements
//     near the editable field
//   - Locale codes are stored in [data-locale] attributes on field wrappers
//   - These DOM structures are not part of any public Contentful contract and
//     may change at any time — treat all context as informational only
// ─────────────────────────────────────────────────────────────────────────────

/** Extract entry ID from Contentful URL patterns */
function parseEntryId(url: string): string | null {
  return url.match(/\/entries\/([A-Za-z0-9]+)/)?.[1] ?? null;
}

/** Extract content type ID from Contentful URL patterns */
function parseContentTypeId(url: string): string | null {
  return (
    url.match(/\/content.types\/([A-Za-z0-9_-]+)/i)?.[1] ??
    url.match(/content_types\/([A-Za-z0-9_-]+)/i)?.[1] ??
    null
  );
}

/**
 * Walks up from the editable element up to 8 levels to find an associated
 * field label via multiple strategies.
 */
function findFieldLabel(editableEl: HTMLElement): string | null {
  // Strategy 1: aria-label directly on the element
  const ariaLabel = editableEl.getAttribute('aria-label');
  if (ariaLabel?.trim()) return ariaLabel.trim();

  // Strategy 2: aria-labelledby pointing to another element
  const labelledBy = editableEl.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
  }

  // Strategy 3: Walk up looking for <label> or [data-test-id="field-label"]
  let current: HTMLElement | null = editableEl.parentElement;
  for (let depth = 0; depth < 8 && current; depth++) {
    const label = current.querySelector<HTMLElement>('label');
    if (label?.textContent?.trim()) return label.textContent.trim();

    const testLabel = current.querySelector<HTMLElement>('[data-test-id="field-label"]');
    if (testLabel?.textContent?.trim()) return testLabel.textContent.trim();

    // Contentful uses heading elements for field names in some views
    const heading = current.querySelector<HTMLElement>('h4, h5, [class*="fieldName"]');
    if (heading?.textContent?.trim()) return heading.textContent.trim();

    current = current.parentElement;
  }

  return null;
}

/**
 * Attempts to detect the locale code for the field by looking for
 * [data-locale] attributes on ancestor elements.
 */
function findLocale(editableEl: HTMLElement): string | null {
  let current: HTMLElement | null = editableEl;

  for (let depth = 0; depth < 8 && current; depth++) {
    const locale = current.getAttribute('data-locale');
    if (locale?.trim()) return locale.trim();
    current = current.parentElement;
  }

  return null;
}

/** Build the page-level context from the current location and document */
export function extractPageContext(): PageContext {
  const url = location.href;
  const ctx: PageContext = {
    url,
    hostname: location.hostname,
    title: document.title,
    entryId: parseEntryId(url),
    contentTypeId: parseContentTypeId(url),
  };
  log('PageContext:', ctx);
  return ctx;
}

/** Build field-level context from the selection's editable element */
export function extractFieldContext(sel: SelectionResult): FieldContext {
  const el = sel.editableEl;
  const ctx: FieldContext = {
    fieldLabel: findFieldLabel(el),
    fieldId: el.id || null,
    fieldName: el.getAttribute('name'),
    locale: findLocale(el),
    editableType: sel.editableType,
  };
  log('FieldContext:', ctx);
  return ctx;
}
