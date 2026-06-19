// ─────────────────────────────────────────────────────────────────────────────
// Token Provider Interface
//
// SECURITY RATIONALE:
//   Chrome extensions are distributed as readable source code. Any API keys
//   or AI provider credentials embedded in the bundle can be trivially
//   extracted via Chrome DevTools. Therefore:
//     - No AI provider secrets belong in the extension.
//     - No Azure OpenAI keys belong in the extension.
//     - Backend credentials must remain server-side at all times.
//
//   The extension relies on the user's email (from their Contentful Auth0
//   session) as the identity claim. The backend validates that email against
//   its allowlist. This interface exists to support adding an additional
//   bearer token layer in future (e.g. a backend-issued short-lived token).
//
//   WHY extension-level restrictions are NOT sufficient security:
//     1. The manifest restricts where the script runs, but the extension source
//        can be modified and reloaded to run anywhere.
//     2. Network calls from the extension cannot be fully fingerprinted by the
//        backend — any client can mimic the request format.
//     3. The backend MUST independently authenticate and authorize each request.
// ─────────────────────────────────────────────────────────────────────────────

export interface TokenProvider {
  /**
   * Returns a bearer token for API requests, or null if no token is available.
   * When null, requests are sent without an Authorization header and the
   * backend is responsible for deciding whether to process them.
   */
  getToken(): Promise<string | null>;
}

/**
 * Always returns null — used in the current MVP where identity is established
 * via the user's email claim rather than a separate bearer token.
 */
export class AnonymousTokenProvider implements TokenProvider {
  async getToken(): Promise<string | null> {
    return null;
  }
}

/**
 * Reads a stored token from chrome.storage.sync.
 * Intended for future use when the backend issues short-lived session tokens
 * after the user's email is validated.
 */
export class StorageTokenProvider implements TokenProvider {
  private readonly storageKey: string;

  constructor(storageKey = 'ai_writer_bearer_token') {
    this.storageKey = storageKey;
  }

  async getToken(): Promise<string | null> {
    return new Promise((resolve) => {
      chrome.storage.sync.get(this.storageKey, (data) => {
        const token = data[this.storageKey];
        resolve(typeof token === 'string' && token.length > 0 ? token : null);
      });
    });
  }
}
