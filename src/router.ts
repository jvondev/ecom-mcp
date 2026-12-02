import crypto from "node:crypto";

export interface CacheEntry {
  value: string;
  expiresAt: number;
}

export class TtlResponseCache {
  private readonly store = new Map<string, CacheEntry>();

  constructor(
    private readonly maxEntries = 100,
    private readonly defaultTtlMs = 120_000
  ) {}

  static keyFor(toolName: string, args: Record<string, unknown>): string {
    const normalized = JSON.stringify(args, Object.keys(args).sort());
    return crypto.createHash("sha1").update(`${toolName}:${normalized}`).digest("hex");
  }

  get(key: string): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: string, ttlMs = this.defaultTtlMs): void {
    if (this.store.has(key)) this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

export class StandbyCircuitBreaker {
  private readonly states = new Map<string, { failures: number; openUntil: number }>();

  constructor(
    private readonly failureThreshold = 2,
    private readonly cooldownMs = 60_000
  ) {}

  isOpen(actorSlug: string): boolean {
    const st = this.states.get(actorSlug);
    if (!st) return false;
    if (Date.now() > st.openUntil) {
      if (st.failures >= this.failureThreshold) {
        this.states.delete(actorSlug);
      }
      return false;
    }
    return st.failures >= this.failureThreshold;
  }

  recordSuccess(actorSlug: string): void {
    this.states.delete(actorSlug);
  }

  recordFailure(actorSlug: string): void {
    const prev = this.states.get(actorSlug) || { failures: 0, openUntil: 0 };
    const failures = prev.failures + 1;
    this.states.set(actorSlug, {
      failures,
      openUntil: failures >= this.failureThreshold ? Date.now() + this.cooldownMs : 0,
    });
  }
}

export function buildStandbyEndpointUrl(actorSlug: string, standbyToolName: string): string {
  const [owner, actorName] = actorSlug.split("~");
  return `https://${owner}--${actorName}.apify.actor/v1/tools/${encodeURIComponent(standbyToolName)}`;
}
