import type { AIRequest, AIResponse, ExtensionConfig } from '../types';
import { AIAPIError } from '../types';
import { log, warn } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// API Client
//
// Handles the network request to the backend.
// Does NOT send any AI provider secrets.
// Does NOT inject HTML (returns plain strings).
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_TIMEOUT_MS = 15_000; // 15 seconds

export class AIApiClient {
  constructor(private config: ExtensionConfig) {}

  /**
   * Sends the AI request to the backend.
   * Throws AIAPIError on failure.
   */
  async sendRequest(request: AIRequest): Promise<AIResponse> {
    const url = `${this.config.apiBaseUrl}/api/assistant/aiwriter`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      log(`API Request -> ${url}`, request);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // In the future, if a TokenProvider is used, add the Authorization header here
      // if (token) headers['Authorization'] = `Bearer ${token}`;

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        warn(`API Error HTTP ${response.status}`);
        
        if (response.status === 401) {
          throw new AIAPIError('Unauthorized. Please check your access.', 'unauthorized', 401);
        } else if (response.status === 403) {
          throw new AIAPIError('Forbidden. You do not have permission to use this feature.', 'forbidden', 403);
        } else if (response.status === 429) {
          throw new AIAPIError('Too many requests. Please try again later.', 'rate_limited', 429);
        } else {
          throw new AIAPIError(`Server error (${response.status}). Please try again.`, 'server_error', response.status);
        }
      }

      let data: unknown;
      try {
         data = await response.json();
      } catch (err) {
         throw new AIAPIError('Failed to parse response from server.', 'invalid_response');
      }

      log('API Response <-', data);

      if (!data || typeof data !== 'object') {
        throw new AIAPIError('Invalid response format from server.', 'invalid_response');
      }

      // We expect the backend to return { transformedText: "..." }
      const typedData = data as Record<string, unknown>;
      const transformedText = typedData['transformedText'];

      if (typeof transformedText !== 'string' || !transformedText.trim()) {
         // Also handle the legacy fallback from the older app (which returned 'result' or choices array)
         // but strictly prefer 'transformedText' for the new API contract.
         const fallbackResult = typedData['result'];
         if (typeof fallbackResult === 'string' && fallbackResult.trim()) {
           return { transformedText: fallbackResult.trim() };
         }
         throw new AIAPIError('The AI returned an empty or invalid response.', 'empty_response');
      }

      return {
        transformedText: transformedText.trim(),
        metadata: typedData['metadata'] as AIResponse['metadata'],
      };

    } catch (err) {
      clearTimeout(timeoutId);
      
      if (err instanceof AIAPIError) {
        throw err;
      }
      
      if ((err as Error).name === 'AbortError') {
        throw new AIAPIError('The request timed out. The AI took too long to respond.', 'timeout');
      }

      log('Network Error:', err);
      throw new AIAPIError('A network error occurred. Is the backend running?', 'network_error');
    }
  }
}
