/**
 * Shared type definitions for all LunaVision model infrastructure.
 * Every model, registry entry, and inference result references these interfaces.
 */

// ── Model metadata (mirrors weights/manifest.json) ───────────────────────────

export type NormalisationStrategy = "imagenet" | "unit";
export type DevicePreference = "auto" | "cpu" | "cuda" | "coreml" | "directml";

export interface ModelManifestEntry {
  id: string;
  file: string;
  stage: number;
  description: string;
  inputName: string;
  inputShape: [number, number, number, number]; // [batch, C, H, W]
  outputNames: string[];
  normalisation: NormalisationStrategy;
  device: DevicePreference;
}

export interface ModelManifest {
  version: string;
  models: ModelManifestEntry[];
}

// ── Model lifecycle ───────────────────────────────────────────────────────────

export type ModelStatus =
  | "pending"    // registered but not yet loaded
  | "loading"    // load in progress
  | "ready"      // loaded and ready for inference
  | "missing"    // weights file not present — will skip
  | "error";     // load failed

export interface ModelInfo {
  id: string;
  status: ModelStatus;
  loadedAt?: Date;
  errorMessage?: string;
  weightsPath?: string;
  device?: string;
}

// ── Inference I/O types per pipeline stage ────────────────────────────────────

/** Stage 2 — crater detection */
export interface CraterModelOutput {
  craterCount: number;
  coverage: number;                              // 0-1
  boxes: Array<{ x: number; y: number; w: number; h: number }>; // normalised XYWH
  highDensityRegion: { x: number; y: number; radius: number };
}

/** Stage 3 — rock detection */
export interface RockModelOutput {
  density: number;          // 0-1
  largeBoulderCount: number;
  coverage: number;         // 0-1
  highDensityRegion: { x: number; y: number; radius: number };
  clearestRegion: { x: number; y: number; radius: number };
}

/** Stage 4 — shadow detection */
export interface ShadowModelOutput {
  coverageFraction: number;
  sunAngleDeg: number;
  shadowMask: Float32Array; // H×W values 0-1 (proportion of pixel in shadow)
  primaryRegion: { x: number; y: number; radius: number };
}

/** Stage 5 — terrain classification */
export type TerrainClass = "flat_mare" | "rough_highland" | "crater_floor" | "shadowed" | "mixed";
export const TERRAIN_CLASSES: TerrainClass[] = [
  "flat_mare", "rough_highland", "crater_floor", "shadowed", "mixed",
];

export interface TerrainModelOutput {
  dominantClass: TerrainClass;
  classProbs: Float32Array; // length 5, one per TERRAIN_CLASSES entry
  flatFraction: number;
  flatRegionCenter: { x: number; y: number };
}

/** Stage 6 — slope estimation */
export interface SlopeModelOutput {
  averageDeg: number;
  maxDeg: number;
  flatRegionDeg: number;
}

/** Stage 8 — landing zone generation */
export type ZoneType = "safe" | "moderate" | "hazard";
export const ZONE_TYPES: ZoneType[] = ["safe", "moderate", "hazard"];

export interface LandingZoneModelOutput {
  zones: Array<{
    x: number;
    y: number;
    radius: number;
    confidence: number; // 0-100
    type: ZoneType;
  }>;
}
