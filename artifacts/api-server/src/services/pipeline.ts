/**
 * Analysis Pipeline Orchestrator
 *
 * Execution strategy per stage:
 *   Priority 1 — Local ONNX model via ModelRegistry (zero API cost, offline capable)
 *   Priority 2 — OpenRouter vision/text API (requires OPENROUTER_API_KEY)
 *   Priority 3 — Deterministic computation (roughness, hazard — always available)
 *
 * Stages are now collapsed into a single UnifiedAnalyzer API call to reduce latency
 * and avoid rate limits, unless a local deterministic model is available.
 */

import { logger } from "../lib/logger";
import { ModelRegistry } from "../models/ModelRegistry";
import type { CraterDetectionModel } from "../models/crater/CraterDetectionModel";
import type { TerrainClassificationModel } from "../models/terrain/TerrainClassificationModel";
import type { LandingZoneModel } from "../models/landing/LandingZoneModel";
import type { CraterModelOutput, TerrainModelOutput, LandingZoneModelOutput } from "../models/types";
import { TERRAIN_CLASSES } from "../models/types";
import { parseCraterData, type CraterData } from "./craterDetector";
import { parseRockData } from "./rockDetector";
import { parseShadowData } from "./shadowDetector";
import { parseSlopeData } from "./slopeEstimator";
import { type PreprocessResult } from "./preprocessor";
import { type RockData } from "./rockDetector";
import { type ShadowData } from "./shadowDetector";
import { runUnifiedAnalyzer } from "./unifiedAnalyzer";
import { parseTerrainData, type TerrainData } from "./terrainSegmentor";
import { type SlopeData } from "./slopeEstimator";
import { runRoughnessEstimator, type RoughnessData } from "./roughnessEstimator";
import { parseZoneData, type ZoneData } from "./landingZoneGenerator";
import { runHazardMapper, type HazardData } from "./hazardMapper";
import { parseRecommendationResult, type RecommendationResult } from "./recommendationEngine";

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
  hazardRegion?: { x: number; y: number; radius: number };
  rockRegion?: { x: number; y: number; radius: number };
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

function craterModelOutputToCraterData(out: CraterModelOutput): CraterData {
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
      name: (z as any).name ?? ["Zone Alpha", "Zone Beta", "Zone Gamma"][i],
      type: z.type,
      confidence: z.confidence,
      x: z.x,
      y: z.y,
      radius: z.radius,
    })),
  });
}

function buildDeterministicRecommendation(hazard: HazardData, zones: ZoneData): RecommendationResult {
  const safe = zones.zones.find(z => z.type === "safe");
  const baseConfidence = safe ? safe.confidence : 60;
  const penalty = hazard.level === "CRITICAL" ? 40 : hazard.level === "HIGH" ? 20 : hazard.level === "MODERATE" ? 5 : 0;
  
  return {
    safetyScore: Math.max(0, 100 - penalty),
    landingConfidence: Math.max(0, baseConfidence - (penalty / 2)),
    recommendedZone: safe ? `${safe.name} — Primary safe sector at (${safe.x.toFixed(2)}, ${safe.y.toFixed(2)})` : "No safe zone recommended",
  };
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

  const imageBuffer = Buffer.from(imageBase64, "base64");

  logger.info("Pipeline Start — running unified AI vision request");

  const craterModel = registry.getModel<CraterDetectionModel>("crater_detection");
  const terrainModel = registry.getModel<TerrainClassificationModel>("terrain_classification");
  const landingModel = registry.getModel<LandingZoneModel>("landing_zone");

  // Single AI Call for everything
  let unified;
  try {
    unified = await runUnifiedAnalyzer(imageBase64, apiKey);
  } catch (err: any) {
    logger.warn({ err: err.message }, "Unified AI request failed, falling back to deterministic defaults");
    unified = {
      preprocess: {
        isLunarSurface: true,
        quality: "good" as const,
        lightingCondition: "moderate" as const,
        dominantFeature: "mixed" as const,
        imageDescription: "Offline/Fallback Analysis",
        confidenceFactor: 0.5
      },
      craters: parseCraterData({}),
      rocks: parseRockData({}),
      shadows: parseShadowData({}),
      terrain: parseTerrainData({}),
      slope: parseSlopeData({}),
      zones: parseZoneData({}),
    };
  }
  
  let { preprocess, craters, rocks, shadows, terrain, slope, zones } = unified;

  if (craterModel) {
    logger.info("Stage 2: using local CraterDetectionModel instead of API");
    localModelsUsed.push("crater_detection");
    const out = await craterModel.infer(imageBuffer) as CraterModelOutput;
    craters = craterModelOutputToCraterData(out);
  }

  if (terrainModel) {
    logger.info("Stage 5: using local TerrainClassificationModel");
    localModelsUsed.push("terrain_classification");
    const out = await terrainModel.infer(imageBuffer) as TerrainModelOutput;
    terrain = terrainModelOutputToTerrainData(out);
  }

  // Stage 7 — roughness (pure computation, always instant)
  const roughness: RoughnessData = runRoughnessEstimator(craters, rocks, shadows, slope);

  if (landingModel) {
    logger.info("Stage 8: using local LandingZoneModel");
    localModelsUsed.push("landing_zone");
    const out = await landingModel.infer(imageBuffer) as LandingZoneModelOutput;
    zones = landingModelOutputToZoneData(out);
  }

  // Stage 9 — hazard mapping (pure computation, always instant)
  const hazard = runHazardMapper(craters, rocks, shadows, slope, roughness);

  // Stage 10 — recommendation Engine (deterministic to avoid extra API call)
  const recommendation = buildDeterministicRecommendation(hazard, zones);

  timings["total"] = Date.now() - t0;

  logger.info(
    {
      total: timings["total"],
      localModelsUsed,
      openRouterStages: 1, // Now only 1 call
    },
    "Pipeline complete",
  );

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
    hazardRegion: craters.highDensityRegion,
    rockRegion: rocks.highDensityRegion,
  };

  const debug: PipelineDebug = {
    preprocess, craters, rocks, shadows, terrain,
    slope, roughness, zones, hazard, timings, localModelsUsed,
  };

  return { result, debug };
}
