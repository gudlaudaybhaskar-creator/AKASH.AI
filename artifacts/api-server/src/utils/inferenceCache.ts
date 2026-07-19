/**
 * Inference Result Cache
 *
 * LRU cache keyed on SHA-256 of the raw image buffer.
 * Prevents redundant model forward-passes for identical inputs within the TTL.
 *
 * Design:
 *   - Uses a Map (maintains insertion order) for O(1) get/set/delete.
 *   - On access: entry is deleted and re-inserted → moved to tail (most-recent).
 *   - On insert above capacity: head entry (least-recently used) is evicted.
 *   - TTL is checked on read; expired entries are silently dropped.
 *
 * Defaults:
 *   MAX_SIZE  = 128 entries  (override with CACHE_MAX_SIZE env)
 *   TTL       = 30 minutes   (override with CACHE_TTL_MINUTES env)
 */

import { createHash } from "node:crypto";
import { logger } from "../lib/logger";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  modelId: string;
}

export class InferenceCache {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly maxSize: number;
  private readonly ttlMs: number;

  // Singleton instances per model
  private static instances = new Map<string, InferenceCache>();

  constructor(opts: { maxSize?: number; ttlMinutes?: number } = {}) {
    this.maxSize = opts.maxSize
      ?? parseInt(process.env["CACHE_MAX_SIZE"] ?? "128", 10);
    this.ttlMs = (opts.ttlMinutes
      ?? parseInt(process.env["CACHE_TTL_MINUTES"] ?? "30", 10)) * 60_000;
  }

  static forModel(modelId: string): InferenceCache {
    if (!InferenceCache.instances.has(modelId)) {
      InferenceCache.instances.set(modelId, new InferenceCache());
    }
    return InferenceCache.instances.get(modelId)!;
  }

  // ── Key generation ──────────────────────────────────────────────────────────

  /** SHA-256 of raw image buffer — deterministic, platform-agnostic. */
  static hashBuffer(buf: Buffer): string {
    return createHash("sha256").update(buf).digest("hex");
  }

  /** SHA-256 of a base64 string (used when buffer is not yet decoded). */
  static hashBase64(b64: string): string {
    return createHash("sha256").update(b64, "base64").digest("hex");
  }

  // ── Cache operations ────────────────────────────────────────────────────────

  get<T>(key: string, modelId: string): T | null {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    // Move to tail for LRU ordering
    this.cache.delete(key);
    this.cache.set(key, entry);
    logger.debug({ modelId, key: key.slice(0, 12) }, "Cache hit");
    return entry.value;
  }

  set<T>(key: string, value: T, modelId: string): void {
    // Evict LRU entry if at capacity
    if (this.cache.size >= this.maxSize) {
      const lruKey = this.cache.keys().next().value as string;
      this.cache.delete(lruKey);
      logger.debug({ evicted: lruKey.slice(0, 12) }, "Cache eviction");
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
      modelId,
    });
  }

  invalidate(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }

  stats(): { size: number; maxSize: number; ttlMs: number } {
    return { size: this.cache.size, maxSize: this.maxSize, ttlMs: this.ttlMs };
  }
}

// Single shared global cache (used by ModelRegistry for cross-model caching)
export const globalInferenceCache = new InferenceCache();
