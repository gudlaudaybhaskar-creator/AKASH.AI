/**
 * Analysis Pipeline Orchestrator
 *
 * Execution strategy per stage:
 *   Priority 1 — Local ONNX model via ModelRegistry (zero API cost, offline capable)
 *   Priority 2 — OpenRouter vision/text API (requires OPENROUTER_API_KEY)
 *   Priority 3 — Deterministic computation (roughness, hazard — always available)
 *
 * Parallel rounds:
 *   Round 1 [parallel] — Stages 1–4: preprocessor, craterDetector, rockDetector, shadowDetector
 *   Round 2 [parallel] — Stage 5 terrainSegmentor + Stage 6 slopeEstimator
 *                         + Stage 7 roughnessEstimator (instant computation)
 *   Round 3 [parallel] — Stage 8 landingZoneGenerator + Stage 9 hazardMapper (instant computation)
 *   Round 4            — Stage 10 recommendationEngine
 */

import { logger } from "../lib/logger";
import { ModelRegistry } from "../models/ModelRegistry";
import type { CraterDetectionModel } from "../models/crater/CraterDetectionModel";
import type { TerrainClassificationModel } from "../models/terrain/TerrainClassificationModel";
import type { LandingZoneModel } from "../models/landing/LandingZoneModel";
import type { CraterModelOutput, TerrainModelOutput, LandingZoneModelOutput } from "../models/types";
import { TERRAIN_CLASSES } from "../models/types";

import { runPreprocessor, type PreprocessResult } from "./preprocessor";
import { runCraterDetector, parseCraterData, type CraterData } from "./craterDetector";
import { runRockDetector, type RockData } from "./rockDetector";
import { runShadowDetector, type ShadowData } from "./shadowDetector";
import { runTerrainSegmentor, parseTerrainData, type TerrainData } from "./terrainSegmentor";
import { runSlopeEstimator, type SlopeData } from "./slopeEstimator";
import { runRoughnessEstimator, type RoughnessData } from "./roughnessEstimator";
import { runLandingZoneGenerator, parseZoneData, type ZoneData } from "./landingZoneGenerator";
import { runHazardMapper, type HazardData } from "./hazardMapper";
import { runRecommendationEngine } from "./recommendationEngine";

export interface AnalysisResult {
  safetyScore: number;
  landingConfidence: number;
  hazardLevel: string;
  craterCount: number;
  rockDensity: number;
  averageSlope: number;
  terrainRoughness: number;
  dustLevel: number;
  recommendedZone: string;
  zones: Array<{
    id: string;
    name: string;
    type: string;
    confidence: number;
    x: number;
    y: number;
    radius: number;
  }>;
}

export interface PipelineDebug {
  preprocess: PreprocessResult;
  craters: CraterData;
  rocks: RockData;
  shadows: ShadowData;
  terrain: TerrainData;
  slope: SlopeData;
  roughness: RoughnessData;
  zones: ZoneData;
  hazard: HazardData;
  timings: Record<string, number>;
  localModelsUsed: string[];
}

// ── Local model adapters ──────────────────────────────────────────────────────
// Each adapter converts the typed model output into the CraterData / TerrainData
// / ZoneData shape that the rest of the pipeline expects.

function craterModelOutputToCraterData(out: CraterModelOutput): CraterData {
  // CraterDetectionModel injects total/large/medium/small as bonus fields
  const ext = out as CraterModelOutput & {
    total?: number; large?: number; medium?: number; small?: number;
  };
  return parseCraterData({
    total: ext.total ?? out.craterCount,
    large: ext.large ?? Math.floor(out.craterCount * 0.05),
    medium: ext.medium ?? Math.floor(out.craterCount * 0.35),
    small: ext.small ?? Math.floor(out.craterCount * 0.60),
    coverage: out.coverage,
    highDensityRegion: out.highDensityRegion,
  });
}

function terrainModelOutputToTerrainData(out: TerrainModelOutput): TerrainData {
  const classIdx = TERRAIN_CLASSES.indexOf(out.dominantClass);
  return parseTerrainData({
    dominantType: out.dominantClass,
    flatFraction: out.flatFraction,
    roughFraction: Array.from(out.classProbs)[1] ?? 0.3,
    craterFloorFraction: Array.from(out.classProbs)[2] ?? 0.1,
    flatRegionCenter: out.flatRegionCenter,
    segments: TERRAIN_CLASSES.map((type, i) => ({
      type,
      x: classIdx === i ? out.flatRegionCenter.x - 0.15 : 0.05 + i * 0.18,
      y: classIdx === i ? out.flatRegionCenter.y - 0.15 : 0.2,
      width: 0.3,
      height: 0.3,
      suitability: i === 0 ? "excellent" : i === 1 ? "marginal" : i === 2 ? "unsuitable" : "good",
    })),
  });
}

function landingModelOutputToZoneData(out: LandingZoneModelOutput): ZoneData {
  return parseZoneData({
    zones: out.zones.map((z, i) => ({
      id: `z${i + 1}`,
      name: z.name ?? ["Zone Alpha", "Zone Beta", "Zone Gamma"][i],
      type: z.type,
      confidence: z.confidence,
      x: z.x,
      y: z.y,
      radius: z.radius,
    })),
  });
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

export async function runPipeline(
  imageBase64: string,
  apiKey: string,
): Promise<{ result: AnalysisResult; debug: PipelineDebug }> {
  const t0 = Date.now();
  const timings: Record<string, number> = {};
  const localModelsUsed: string[] = [];
  const registry = ModelRegistry.getInstance();

  // Pre-decode the image buffer once — local models consume the buffer,
  // OpenRouter services use the original base64 string.
  const imageBuffer = Buffer.from(imageBase64, "base64");

  // ── Round 1: preprocess + crater + rock + shadow (all parallel) ─────────────
  logger.info("Pipeline Round 1 — preprocess, crater, rock, shadow (parallel)");

  const craterModel = registry.getModel<CraterDetectionModel>("crater_detection");

  const [preprocess, craters, rocks, shadows] = await Promise.all([
    // Stage 1 — preprocessor (always OpenRouter; lightweight describe call)
    runPreprocessor(imageBase64, apiKey),

    // Stage 2 — crater detection
    (async (): Promise<CraterData> => {
      if (craterModel) {
        logger.info("Stage 2: using local CraterDetectionModel");
        localModelsUsed.push("crater_detection");
        const out = await craterModel.infer(imageBuffer) as CraterModelOutput;
        return craterModelOutputToCraterData(out);
      }
      return runCraterDetector(imageBase64, apiKey);
    })(),

    // Stage 3 — rock detection (OpenRouter; no local model registered yet)
    runRockDetector(imageBase64, apiKey),

    // Stage 4 — shadow detection (OpenRouter; no local model registered yet)
    runShadowDetector(imageBase64, apiKey),
  ]);

  timings["round1"] = Date.now() - t0;
  logger.info({ ms: timings["round1"], localModels: localModelsUsed.length }, "Round 1 complete");

  // ── Round 2: terrain + slope (parallel) + roughness (instant) ──────────────
  logger.info("Pipeline Round 2 — terrain segmentation, slope estimation, roughness");
  const t2 = Date.now();

  const terrainModel = registry.getModel<TerrainClassificationModel>("terrain_classification");

  const [terrain, slope] = await Promise.all([
    // Stage 5 — terrain segmentation
    (async (): Promise<TerrainData> => {
      if (terrainModel) {
        logger.info("Stage 5: using local TerrainClassificationModel");
        localModelsUsed.push("terrain_classification");
        const out = await terrainModel.infer(imageBuffer) as TerrainModelOutput;
        return terrainModelOutputToTerrainData(out);
      }
      return runTerrainSegmentor(imageBase64, craters, rocks, shadows, apiKey);
    })(),

    // Stage 6 — slope estimation (OpenRouter; no local model registered yet)
    runSlopeEstimator(imageBase64, shadows, {
      dominantType: "mixed",
      flatFraction: 0.35,
      roughFraction: 0.35,
      craterFloorFraction: 0.15,
      segments: [],
      flatRegionCenter: { x: 0.35, y: 0.35 },
    }, apiKey),
  ]);

  // Stage 7 — roughness (pure computation, always instant)
  const roughness: RoughnessData = runRoughnessEstimator(craters, rocks, shadows, slope);

  timings["round2"] = Date.now() - t2;
  logger.info({ ms: timings["round2"] }, "Round 2 complete");

  // ── Round 3: zone generation + hazard mapping (parallel) ───────────────────
  logger.info("Pipeline Round 3 — landing zone generation + hazard mapping");
  const t3 = Date.now();

  const landingModel = registry.getModel<LandingZoneModel>("landing_zone");

  const [zones, hazard] = await Promise.all([
    // Stage 8 — landing zone generation
    (async (): Promise<ZoneData> => {
      if (landingModel) {
        logger.info("Stage 8: using local LandingZoneModel");
        localModelsUsed.push("landing_zone");
        const out = await landingModel.infer(imageBuffer) as LandingZoneModelOutput;
        return landingModelOutputToZoneData(out);
      }
      return runLandingZoneGenerator(
        imageBase64, craters, rocks, shadows, terrain, slope, roughness, apiKey,
      );
    })(),

    // Stage 9 — hazard mapping (pure computation, always instant)
    Promise.resolve(runHazardMapper(craters, rocks, shadows, slope, roughness)),
  ]);

  timings["round3"] = Date.now() - t3;
  logger.info({ ms: timings["round3"] }, "Round 3 complete");

  // ── Round 4: recommendation synthesis ──────────────────────────────────────
  logger.info("Pipeline Round 4 — recommendation engine");
  const t4 = Date.now();
  const recommendation = await runRecommendationEngine(
    preprocess, craters, rocks, slope, roughness, zones, hazard, apiKey,
  );
  timings["round4"] = Date.now() - t4;
  timings["total"] = Date.now() - t0;

  logger.info(
    {
      total: timings["total"],
      localModelsUsed,
      openRouterStages: 10 - localModelsUsed.length,
    },
    "Pipeline complete",
  );

  // ── Assemble final AnalysisResult ──────────────────────────────────────────
  const result: AnalysisResult = {
    safetyScore: recommendation.safetyScore,
    landingConfidence: recommendation.landingConfidence,
    hazardLevel: hazard.level,
    craterCount: craters.total,
    rockDensity: roughness.subIndex.rockContribution,
    averageSlope: slope.averageDegrees,
    terrainRoughness: roughness.index,
    dustLevel: roughness.dustLevel,
    recommendedZone: recommendation.recommendedZone,
    zones: zones.zones,
  };

  const debug: PipelineDebug = {
    preprocess, craters, rocks, shadows, terrain,
    slope, roughness, zones, hazard, timings, localModelsUsed,
  };

  return { result, debug };
}
