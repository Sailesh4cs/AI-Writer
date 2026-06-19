import type { UserIdentity } from '../types';
import { log, warn } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// Contentful Auth0 Session Extractor
//
// Contentful authenticates users via Auth0 and uses the @auth0/auth0-spa-js
// library, which caches the session in localStorage under keys matching:
//   @@auth0spajs@@::<clientId>::<audience>::<scope>
//
// The cached JSON value has approximately this shape:
// {
//   body: {
//     decodedToken: {
//       user: { email, name, sub, ... }   ← preferred source
//     },
//     id_token: "<JWT>",                  ← fallback: decode the JWT payload
//     access_token: "<JWT>"               ← last resort
//   }
// }
//
// SECURITY NOTE:
//   We only READ data that is already in localStorage for this origin.
//   The content script runs on app.contentful.com, so accessing its
//   localStorage is a legitimate same-origin read — no credentials are
//   intercepted or transmitted to third parties.
//
//   The extracted email is sent to YOUR OWN backend /validate endpoint.
//   The backend is responsible for verifying the email against its allowlist.
// ─────────────────────────────────────────────────────────────────────────────

const AUTH0_KEY_PREFIX = '@@auth0spajs@@';

interface Auth0UserPayload {
  email?: string;
  name?: string;
  sub?: string;
  [key: string]: unknown;
}

interface Auth0CacheEntry {
  body?: {
    decodedToken?: {
      user?: Auth0UserPayload;
    };
    id_token?: string;
    access_token?: string;
  };
  [key: string]: unknown;
}

/**
 * Decodes the payload section of a JWT without signature verification.
 *
 * This is NOT cryptographic verification — it is purely for reading the
 * publicly visible claims. The backend must verify the token independently
 * before granting any access.
 */
function decodeJwtPayload(jwt: string): Auth0UserPayload | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    // Base64url → Base64 → JSON
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    // Pad to multiple of 4
    const padded = base64 + '==='.slice((base64.length + 3) % 4);
    return JSON.parse(atob(padded)) as Auth0UserPayload;
  } catch {
    return null;
  }
}

function buildIdentity(user: Auth0UserPayload): UserIdentity | null {
  if (typeof user.email !== 'string' || !user.email) return null;
  return {
    email: user.email,
    name: typeof user.name === 'string' ? user.name : undefined,
    sub: typeof user.sub === 'string' ? user.sub : undefined,
  };
}

/**
 * Scans localStorage for the Contentful Auth0 session and extracts the
 * logged-in user's email, display name, and Auth0 subject identifier.
 *
 * Returns null when:
 *  - localStorage is inaccessible
 *  - No Auth0 session key exists (user is not logged in)
 *  - The session contains no email claim
 */
export function extractContentfulUser(): UserIdentity | null {
  try {
    const auth0Keys: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(AUTH0_KEY_PREFIX)) {
        auth0Keys.push(key);
      }
    }

    if (auth0Keys.length === 0) {
      warn('No Auth0 localStorage keys found — user may not be logged into Contentful');
      return null;
    }

    log(`Found ${auth0Keys.length} Auth0 session key(s)`);

    for (const key of auth0Keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;

      let entry: Auth0CacheEntry;
      try {
        entry = JSON.parse(raw) as Auth0CacheEntry;
      } catch {
        warn(`Failed to parse Auth0 cache for key: ${key}`);
        continue;
      }

      // ── Strategy 1: decodedToken.user (already parsed by Auth0 SPA JS) ────
      const decoded = entry.body?.decodedToken?.user;
      if (decoded) {
        const identity = buildIdentity(decoded);
        if (identity) {
          log(`User extracted via decodedToken.user: ${identity.email}`);
          return identity;
        }
      }

      // ── Strategy 2: decode id_token JWT payload ───────────────────────────
      const idToken = entry.body?.id_token;
      if (idToken) {
        const payload = decodeJwtPayload(idToken);
        if (payload) {
          const identity = buildIdentity(payload);
          if (identity) {
            log(`User extracted via id_token JWT: ${identity.email}`);
            return identity;
          }
        }
      }

      // ── Strategy 3: decode access_token JWT payload (last resort) ─────────
      const accessToken = entry.body?.access_token;
      if (accessToken) {
        const payload = decodeJwtPayload(accessToken);
        if (payload) {
          const identity = buildIdentity(payload);
          if (identity) {
            log(`User extracted via access_token JWT: ${identity.email}`);
            return identity;
          }
        }
      }
    }

    warn('Auth0 session keys found but no email could be extracted');
    return null;

  } catch (err) {
    warn('Unexpected error accessing localStorage:', err);
    return null;
  }
}
