import { v4 as uuidv4 } from "uuid";
import type {
  Session,
  SessionInput,
  ModelOutput,
  SessionStatus,
  CurateInput,
} from "../schema/session.schema.js";
import type { PRD } from "../schema/prd.schema.js";
import { sessionKeyStore } from "./keyStore.js";

/**
 * ===== Session Store =====
 * In-memory session storage with TTL
 */
export class SessionStore {
  private sessions: Map<string, Session> = new Map();
  private ttlMs: number;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(ttlMinutes: number = 30) {
    this.ttlMs = ttlMinutes * 60 * 1000;
  }

  /**
   * Start automatic cleanup
   */
  startCleanup(intervalMs: number = 60000): void {
    if (this.cleanupInterval) return;

    this.cleanupInterval = setInterval(() => {
      this.cleanupExpired();
    }, intervalMs);
  }

  /**
   * Stop automatic cleanup
   */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Create a new session
   */
  create(input: SessionInput): Session {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.ttlMs);

    // Initialize model outputs
    const outputs: ModelOutput[] = input.models.map((modelId) => ({
      modelId,
      status: "pending",
      prd: null,
      reviewedPRD: null,
      reviewOutput: null,
      error: null,
      generatedAt: null,
      reviewedAt: null,
    }));

    const session: Session = {
      id: uuidv4(),
      status: "created",
      input,
      outputs,
      curatedPRD: null,
      curateInput: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    this.sessions.set(session.id, session);
    return session;
  }

  /**
   * Get a session by ID
   */
  get(id: string): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    // Check if expired
    if (new Date(session.expiresAt) < new Date()) {
      this.sessions.delete(id);
      return undefined;
    }

    return session;
  }

  /**
   * Update session status
   */
  updateStatus(id: string, status: SessionStatus): Session | undefined {
    const session = this.get(id);
    if (!session) return undefined;

    session.status = status;
    session.updatedAt = new Date().toISOString();
    return session;
  }

  /**
   * Update a specific model output
   */
  updateModelOutput(
    sessionId: string,
    modelId: string,
    update: Partial<ModelOutput>
  ): Session | undefined {
    const session = this.get(sessionId);
    if (!session) return undefined;

    const outputIndex = session.outputs.findIndex((o) => o.modelId === modelId);
    if (outputIndex === -1) return undefined;

    session.outputs[outputIndex] = {
      ...session.outputs[outputIndex],
      ...update,
    };
    session.updatedAt = new Date().toISOString();

    return session;
  }

  /**
   * Set curated PRD
   */
  setCuratedPRD(
    id: string,
    curatedPRD: PRD,
    curateInput: CurateInput
  ): Session | undefined {
    const session = this.get(id);
    if (!session) return undefined;

    session.curatedPRD = curatedPRD;
    session.curateInput = curateInput;
    session.status = "completed";
    session.updatedAt = new Date().toISOString();

    return session;
  }

  /**
   * Delete a session and its associated API keys
   */
  delete(id: string): boolean {
    // Also delete any associated API keys
    sessionKeyStore.delete(id);
    return this.sessions.delete(id);
  }

  /**
   * Get all sessions (for debugging)
   */
  getAll(): Session[] {
    return Array.from(this.sessions.values()).filter(
      (s) => new Date(s.expiresAt) >= new Date()
    );
  }

  /**
   * Clean up expired sessions and their associated API keys
   */
  cleanupExpired(): number {
    const now = new Date();
    let cleaned = 0;
    const expiredIds: string[] = [];

    for (const [id, session] of this.sessions) {
      if (new Date(session.expiresAt) < now) {
        this.sessions.delete(id);
        expiredIds.push(id);
        cleaned++;
      }
    }

    // Clean up API keys for expired sessions
    if (expiredIds.length > 0) {
      sessionKeyStore.cleanupForSessions(expiredIds);
    }

    return cleaned;
  }

  /**
   * Get session count
   */
  get size(): number {
    return this.sessions.size;
  }
}

/**
 * Global session store instance
 */
export const sessionStore = new SessionStore();
