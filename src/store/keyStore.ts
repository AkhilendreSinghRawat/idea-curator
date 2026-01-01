import type { ApiKeys } from "../schema/session.schema.js";

/**
 * ===== Session Key Store =====
 * In-memory storage for session-scoped API keys (BYOK)
 *
 * Security guarantees:
 * - Keys are stored in memory only, never persisted to disk
 * - Keys are never logged or returned in API responses
 * - Keys are automatically deleted when session expires
 * - Keys are tied to a single session and cannot be reused
 */
export class SessionKeyStore {
  private keys: Map<string, ApiKeys> = new Map();

  /**
   * Store API keys for a session
   * Called when session is created with user-provided keys
   */
  store(sessionId: string, apiKeys: ApiKeys): void {
    // Only store if at least one key is provided
    if (apiKeys.geminiApiKey || apiKeys.openRouterApiKey) {
      this.keys.set(sessionId, { ...apiKeys });
    }
  }

  /**
   * Get API keys for a session
   * Returns undefined if no keys stored (use global keys instead)
   */
  get(sessionId: string): ApiKeys | undefined {
    return this.keys.get(sessionId);
  }

  /**
   * Delete API keys for a session
   * Called when session is deleted or expires
   */
  delete(sessionId: string): boolean {
    return this.keys.delete(sessionId);
  }

  /**
   * Check if session has custom API keys
   */
  has(sessionId: string): boolean {
    return this.keys.has(sessionId);
  }

  /**
   * Clean up keys for expired sessions
   * Should be called with session IDs that are being cleaned up
   */
  cleanupForSessions(sessionIds: string[]): number {
    let cleaned = 0;
    for (const sessionId of sessionIds) {
      if (this.keys.delete(sessionId)) {
        cleaned++;
      }
    }
    return cleaned;
  }

  /**
   * Get count of stored key sets
   */
  get size(): number {
    return this.keys.size;
  }
}

/**
 * Global session key store instance
 */
export const sessionKeyStore = new SessionKeyStore();
