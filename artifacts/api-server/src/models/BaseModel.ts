/**
 * BaseModel — Abstract contract for all LunaVision inference models.
 *
 * Every concrete model (CraterDetectionModel, TerrainClassificationModel, …)
 * extends this class, implements the two abstract methods, and inherits:
 *   - caching via InferenceCache
 *   - status lifecycle tracking
 *   - safe run() with automatic cache lookup
 */

import type { ModelManifestEntry, ModelStatus, ModelInfo } from "./types";
import { InferenceCache } from "../utils/inferenceCache";
import { logger } from "../lib/logger";

export abstract class BaseModel {
  /** Unique identifier matching manifest.json's `id` field. */
  abstract readonly id: string;

  protected _status: ModelStatus = "pending";
  protected _loadedAt?: Date;
  protected _errorMessage?: string;
  protected _weightsPath?: string;
  protected _device?: string;

  /** Model-specific cache instance (shared across calls to the same model). */
  protected readonly cache: InferenceCache;

  constructor() {
    // Cache is lazily bound to this model's id after construction
    this.cache = new InferenceCache();
  }

  // ── Lifecycle ───────────────────────────────────────────────────────────────

  get isLoaded(): boolean {
    return this._status === "ready";
  }

  get status(): ModelStatus {
    return this._status;
  }

  info(): ModelInfo {
    return {
      id: this.id,
      status: this._status,
      loadedAt: this._loadedAt,
      errorMessage: this._errorMessage,
      weightsPath: this._weightsPath,
      device: this._device,
    };
  }

  // ── Abstract interface ──────────────────────────────────────────────────────

  /**
   * Load the model from disk using the provided InferenceSession.
   * Called exactly once by ModelRegistry during server startup.
   * Implementations must set `this._status = "ready"` on success.
   */
  abstract load(entry: ModelManifestEntry, weightsPath: string): Promise<void>;

  /**
   * Run inference on a raw image buffer.
   * Implementations should use `this.cachedRun()` to get automatic caching.
   */
  abstract infer(imageBuffer: Buffer): Promise<unknown>;

  // ── Caching helpers ─────────────────────────────────────────────────────────

  /**
   * Runs inference with automatic SHA-256 cache lookup.
   * The `runFn` is only called on a cache miss.
   */
  protected async cachedRun<T>(
    imageBuffer: Buffer,
    runFn: () => Promise<T>,
  ): Promise<T> {
    const key = InferenceCache.hashBuffer(imageBuffer);
    const cached = this.cache.get<T>(key, this.id);
    if (cached !== null) {
      return cached;
    }
    const result = await runFn();
    this.cache.set(key, result, this.id);
    return result;
  }

  // ── Error handling ──────────────────────────────────────────────────────────

  protected setError(err: unknown): void {
    this._status = "error";
    this._errorMessage = err instanceof Error ? err.message : String(err);
    logger.error({ modelId: this.id, err }, "Model load error");
  }

  protected setReady(weightsPath: string, device: string): void {
    this._status = "ready";
    this._loadedAt = new Date();
    this._weightsPath = weightsPath;
    this._device = device;
    logger.info({ modelId: this.id, device, weightsPath }, "Model ready");
  }
}
