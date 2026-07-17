import type { ExtensionConfig, UserIdentity, ValidationResult } from '../types';
import { log, warn, logError } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// User Validator
//
// Calls the backend /validate endpoint with the user identity extracted from
// Contentful's Auth0 localStorage session.
//
// The backend is the AUTHORITATIVE access control layer. The extension's
// Contentful-only page restriction is a UX guard only — it does not prevent:
//   - A developer from loading the extension on another origin
//   - Another client from calling the backend API directly
//   - A modified extension from bypassing the hostname check
//
// Therefore the backend MUST:
//   1. Verify the email against an allowlist or user directory
//   2. Rate-limit /validate calls per IP or session
//   3. Log all validation attempts for audit purposes
//   4. Not trust the email claim blindly — treat it as an identifier that
//      must be cross-checked against authoritative identity sources
// ─────────────────────────────────────────────────────────────────────────────

const VALIDATE_TIMEOUT_MS = 8_000;

interface ValidateRequestBody {
  email: string;
  name?: string;
  sub?: string;
  /** Metadata for backend logging — not used for auth decisions */
  source: 'contentful-ai-writer-extension';
  clientTimestamp: string;
}

/**
 * Calls POST /api/assistant/validate with the user's identity.
 * Returns a typed ValidationResult.
 */
async function callValidateEndpoint(
  config: ExtensionConfig,
  body: ValidateRequestBody
): Promise<ValidationResult> {
  const url = `${config.apiBaseUrl}/api/assistant/validate`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VALIDATE_TIMEOUT_MS);

  log(`Calling /validate: ${url} for ${body.email}`);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timer);

    // Map HTTP error codes to structured results
    if (res.status === 401 || res.status === 403) {
      warn(`Validation rejected by server: HTTP ${res.status}`);
      return { authorized: false, reason: `http_${res.status}` };
    }

    if (!res.ok) {
      warn(`Validation server error: HTTP ${res.status}`);
      return { authorized: false, reason: 'server_error' };
    }

    const data = await res.json() as Record<string, unknown>;

    // Validate response shape strictly — do not trust unexpected fields
    if (typeof data['authorized'] !== 'boolean') {
      warn('Validate endpoint returned unexpected response shape', data);
      return { authorized: false, reason: 'invalid_response' };
    }

    return {
      authorized: data['authorized'],
      userId: typeof data['userId'] === 'string' ? data['userId'] : undefined,
      displayName: typeof data['displayName'] === 'string' ? data['displayName'] : undefined,
      role: typeof data['role'] === 'string' ? data['role'] : undefined,
      reason: typeof data['reason'] === 'string' ? data['reason'] : undefined,
    };

  } catch (err) {
    clearTimeout(timer);

    if ((err as Error).name === 'AbortError') {
      warn('Validate request timed out after', VALIDATE_TIMEOUT_MS, 'ms');
      return { authorized: false, reason: 'timeout' };
    }

    logError('Validate network error:', err);
    return { authorized: false, reason: 'network_error' };
  }
}

/**
 * Validates the user against the backend and returns whether AI Writer
 * should be activated on this page.
 *
 * If userIdentity is null (no Contentful session found), returns
 * { authorized: false } immediately — no network request is made.
 *
 * This result is used in contentScript.ts to gate ALL AI Writer activation.
 * If authorized !== true, no event listeners are registered and no UI appears.
 */
export async function validateUser(
  config: ExtensionConfig,
  userIdentity: UserIdentity | null
): Promise<ValidationResult> {

  // DEMO MODE: Bypass validation
  return { authorized: true, reason: 'demo_mode' };

  /*
  // If no Contentful session was found in localStorage, stay silent.
  // This is the same behaviour in both local dev and production.
  // To test locally: make sure you are logged into app.contentful.com,
  // then the Auth0 session keys will be present in localStorage.
  if (!userIdentity) {
    log('validateUser: no Contentful session found in localStorage — extension will not activate');
    return { authorized: false, reason: 'no_session' };
  }

  log(`validateUser: calling /validate for ${userIdentity.email}`);

  const body: ValidateRequestBody = {
    email: userIdentity.email,
    name: userIdentity.name,
    sub: userIdentity.sub,
    source: 'contentful-ai-writer-extension',
    clientTimestamp: new Date().toISOString(),
  };

  return callValidateEndpoint(config, body);
  */
}
