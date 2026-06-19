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

      const PROMPTS: Record<string, string> = {
        'Improve Writing': 'Improve the writing quality. Return only the improved text, no explanation: ',
        'Make Shorter': 'Make the following text shorter and more concise. Return only the result: ',
        'Make Longer': 'Expand the following text with more detail. Return only the result: ',
        'Fix Grammar': 'Fix all grammar and spelling errors. Return only the corrected text: ',
        'Change Tone': `Rewrite in a ${request.tone || 'professional'} tone. Return only the rewritten text: `
      };

      // Exactly match the prompt format from Field.tsx
      const promptText = (PROMPTS[request.action] || `Please process this text (${request.action}): `) + '"' + request.selectedText + '"';

      const payload = {
        temperature: 0.7,
        max_tokens: 1500,
        messages: [
          { role: 'user', content: promptText }
        ]
      };

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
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

      let data: Record<string, unknown>;
      try {
         data = await response.json() as Record<string, unknown>;
      } catch (err) {
         throw new AIAPIError('Failed to parse response from server.', 'invalid_response');
      }

      log('API Response <-', data);

      if (!data || typeof data !== 'object') {
        throw new AIAPIError('Invalid response format from server.', 'invalid_response');
      }

      // Handle both { result: "..." } and OpenAI choices shape (copied from working React app)
      const raw = data['result'];
      
      // Portal wraps result as a JSON string — parse it if needed
      const parsed = typeof raw === 'string' ? (() => { 
        try { return JSON.parse(raw); } catch { return raw; } 
      })() : raw;

      const messages = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as Record<string, unknown> | null)?.result)
          ? (parsed as Record<string, unknown>).result
          : null;

      const text = messages
        ? (messages.find((m: any) => m.role === 'assistant')?.content ?? messages[messages.length - 1]?.content ?? '')
        : (typeof parsed === 'string' ? parsed : ((data['choices'] as any[])?.[0]?.message?.content ?? ''));

      if (typeof text !== 'string' || !text.trim()) {
         throw new AIAPIError('The AI returned an empty or invalid response.', 'empty_response');
      }

      return {
        transformedText: text.trim(),
        metadata: data['metadata'] as AIResponse['metadata'],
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
