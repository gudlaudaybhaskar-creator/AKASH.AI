/**
 * ModelRegistry — Singleton that owns all model lifecycle.
 *
 * Startup flow (called once from src/index.ts before the server listens):
 *
 *   1. Read weights/manifest.json to learn which models are expected.
 *   2. Scan the weights/ directory for .onnx files that are actually present.
 *   3. For each present model, instantiate the correct concrete class and call load().
 *   4. Models that are absent are registered as "missing" — no error, just a log.
 *   5. Log a summary table so the operator knows exactly what is active.
 *
 * Runtime lookup:
 *   ModelRegistry.getInstance().isAvailable('crater_detection')  // boolean
 *   ModelRegistry.getInstance().getModel('crater_detection')     // BaseModel | null
 *
 * Thread safety: Node.js is single-threaded, so no locking is needed.
 */

import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { BaseModel } from "./BaseModel";
import type { ModelManifest, ModelManifestEntry, ModelInfo } from "./types";
import { CraterDetectionModel } from "./crater/CraterDetectionModel";
import { TerrainClassificationModel } from "./terrain/TerrainClassificationModel";
import { LandingZoneModel } from "./landing/LandingZoneModel";
import { logDeviceInfo } from "../utils/deviceManager";
import { logger } from "../lib/logger";

// ── Paths ─────────────────────────────────────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The compiled entry point lives at dist/index.mjs, so __dirname = …/api-server/dist/.
// One level up reaches …/api-server/, then into weights/.
const WEIGHTS_DIR = path.resolve(__dirname, "../weights");
const MANIFEST_PATH = path.join(WEIGHTS_DIR, "manifest.json");

// ── Model factory ─────────────────────────────────────────────────────────────

/** Maps manifest model IDs to their concrete class constructors. */
const MODEL_CONSTRUCTORS: Record<string, new () => BaseModel> = {
  crater_detection:       CraterDetectionModel,
  terrain_classification: TerrainClassificationModel,
  landing_zone:           LandingZoneModel,
  // Add future models here — rock_detection, shadow_detection, slope_estimation …
  // rock_detection:      RockDetectionModel,
  // shadow_detection:    ShadowDetectionModel,
  // slope_estimation:    SlopeEstimationModel,
};

// ── Registry ──────────────────────────────────────────────────────────────────

export class ModelRegistry {
  private static _instance: ModelRegistry | null = null;
  private readonly models = new Map<string, BaseModel>();
  private _initialized = false;

  private constructor() {}

  static getInstance(): ModelRegistry {
    if (!ModelRegistry._instance) {
      ModelRegistry._instance = new ModelRegistry();
    }
    return ModelRegistry._instance;
  }

  get initialized(): boolean {
    return this._initialized;
  }

  // ── Startup ─────────────────────────────────────────────────────────────────

  async initialize(): Promise<void> {
    if (this._initialized) return;

    logDeviceInfo();
    logger.info({ weightsDir: WEIGHTS_DIR }, "ModelRegistry initialising");

    const manifest = this.loadManifest();
    if (!manifest) {
      logger.warn("No manifest.json found — skipping model loading");
      this._initialized = true;
      return;
    }

    // Parallel load: each model tries to load concurrently
    await Promise.all(
      manifest.models.map(entry => this.loadEntry(entry)),
    );

    this.logSummary();
    this._initialized = true;
  }

  private loadManifest(): ModelManifest | null {
    if (!fs.existsSync(MANIFEST_PATH)) return null;
    try {
      const raw = fs.readFileSync(MANIFEST_PATH, "utf8");
      return JSON.parse(raw) as ModelManifest;
    } catch (err) {
      logger.error({ err, path: MANIFEST_PATH }, "Failed to parse manifest.json");
      return null;
    }
  }

  private async loadEntry(entry: ModelManifestEntry): Promise<void> {
    const weightsPath = path.join(WEIGHTS_DIR, entry.file);

    if (!fs.existsSync(weightsPath)) {
      // Not a fatal error — pipeline will fall back to OpenRouter for this stage
      logger.info(
        { modelId: entry.id, file: entry.file },
        "Weights not present — stage will use OpenRouter fallback",
      );
      return;
    }

    const Ctor = MODEL_CONSTRUCTORS[entry.id];
    if (!Ctor) {
      logger.warn(
        { modelId: entry.id },
        "No constructor registered for this model id — skipping",
      );
      return;
    }

    const model = new Ctor();
    this.models.set(entry.id, model);

    try {
      await model.load(entry, weightsPath);
    } catch (err) {
      // Model stays in the map but isLoaded() returns false — safe degradation
      logger.error({ err, modelId: entry.id }, "Model load failed — will use fallback");
    }
  }

  private logSummary(): void {
    const rows = Array.from(this.models.values()).map(m => {
      const info = m.info();
      return `  ${info.status === "ready" ? "✓" : "✗"} ${info.id.padEnd(25)} ${info.status.padEnd(10)} ${info.device ?? "—"}`;
    });

    if (rows.length === 0) {
      logger.info("ModelRegistry: no models loaded — all stages using OpenRouter");
    } else {
      logger.info(`ModelRegistry loaded:\n${rows.join("\n")}`);
    }
  }

  // ── Runtime lookup ───────────────────────────────────────────────────────────

  /** True only if the model exists and its session is fully ready for inference. */
  isAvailable(id: string): boolean {
    return this.models.get(id)?.isLoaded ?? false;
  }

  /** Returns the model instance or null if not loaded. */
  getModel<T extends BaseModel = BaseModel>(id: string): T | null {
    const model = this.models.get(id);
    return model?.isLoaded ? (model as T) : null;
  }

  /** Snapshot of every registered model's status (for /api/healthz or admin). */
  allInfo(): ModelInfo[] {
    return Array.from(this.models.values()).map(m => m.info());
  }

  /** Number of models currently ready for inference. */
  get readyCount(): number {
    return Array.from(this.models.values()).filter(m => m.isLoaded).length;
  }
}
