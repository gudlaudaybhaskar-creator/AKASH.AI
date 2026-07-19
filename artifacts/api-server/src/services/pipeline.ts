/**
 * Analysis Pipeline Orchestrator
 *
 * Runs all 10 stages with optimal parallelism:
 *
 *   Round 1 [parallel] — Stages 1–4: preprocessor, craterDetector, rockDetector, shadowDetector
 *   Round 2 [parallel] — Stage 5 (terrainSegmentor vision call) + Stage 6 (slopeEstimator vision)
 *                         + Stage 7 (roughnessEstimator, pure computation, starts after round 1)
 *   Round 3 [parallel] — Stage 8 (landingZoneGenerator vision) + Stage 9 (hazardMapper, computation)
 *   Round 4            — Stage 10 (recommendationEngine text call)
 *
 * Returns the AnalysisResult shape expected by the frontend and /api/analyse route.
 */

import { logger } from "../lib/logger";
import { runPreprocessor, type PreprocessResult } from "./preprocessor";
import { runCraterDetector, type CraterData } from "./craterDetector";
import { runRockDetector, type RockData } from "./rockDetector";
import { runShadowDetector, type ShadowData } from "./shadowDetector";
import { runTerrainSegmentor, type TerrainData } from "./terrainSegmentor";
import { runSlopeEstimator, type SlopeData } from "./slopeEstimator";
import { runRoughnessEstimator, type RoughnessData } from "./roughnessEstimator";
import { runLandingZoneGenerator, type ZoneData } from "./landingZoneGenerator";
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
}

export async function runPipeline(
  imageBase64: string,
  apiKey: string,
): Promise<{ result: AnalysisResult; debug: PipelineDebug }> {
  const t0 = Date.now();
  const timings: Record<string, number> = {};

  // ── Round 1: vision-only, all see raw image ─────────────────────────────────
  logger.info("Pipeline Round 1 — preprocess, crater, rock, shadow (parallel)");
  const [preprocess, craters, rocks, shadows] = await Promise.all([
    runPreprocessor(imageBase64, apiKey),
    runCraterDetector(imageBase64, apiKey),
    runRockDetector(imageBase64, apiKey),
    runShadowDetector(imageBase64, apiKey),
  ]);
  timings["round1"] = Date.now() - t0;
  logger.info({ ms: timings["round1"] }, "Round 1 complete");

  // ── Round 2: terrain + slope (vision, parallel) + roughness (computation) ──
  logger.info("Pipeline Round 2 — terrain segmentation, slope estimation, roughness (parallel)");
  const t2 = Date.now();
  const [terrain, slope, roughness] = await Promise.all([
    runTerrainSegmentor(imageBase64, craters, rocks, shadows, apiKey),
    runSlopeEstimator(imageBase64, shadows, { dominantType: "mixed", flatFraction: 0.35, roughFraction: 0.35, craterFloorFraction: 0.15, segments: [], flatRegionCenter: { x: 0.35, y: 0.35 } }, apiKey),
    Promise.resolve(runRoughnessEstimator(craters, rocks, shadows, { averageDegrees: 3, maxDegrees: 10, flatRegionSlope: 1.5, slopeConfidence: 0.7, slopeCategory: "gentle" })),
  ]) as [TerrainData, SlopeData, RoughnessData];
  // Re-compute roughness with actual slope (fast, synchronous)
  const roughnessFinal: RoughnessData = runRoughnessEstimator(craters, rocks, shadows, slope);
  timings["round2"] = Date.now() - t2;
  logger.info({ ms: timings["round2"] }, "Round 2 complete");

  // ── Round 3: zone generation (vision) + hazard mapping (computation) ────────
  logger.info("Pipeline Round 3 — landing zone generation + hazard mapping (parallel)");
  const t3 = Date.now();
  const [zones, hazard] = await Promise.all([
    runLandingZoneGenerator(imageBase64, craters, rocks, shadows, terrain, slope, roughnessFinal, apiKey),
    Promise.resolve(runHazardMapper(craters, rocks, shadows, slope, roughnessFinal)),
  ]) as [ZoneData, HazardData];
  timings["round3"] = Date.now() - t3;
  logger.info({ ms: timings["round3"] }, "Round 3 complete");

  // ── Round 4: recommendation synthesis (text) ────────────────────────────────
  logger.info("Pipeline Round 4 — recommendation engine");
  const t4 = Date.now();
  const recommendation = await runRecommendationEngine(
    preprocess, craters, rocks, slope, roughnessFinal, zones, hazard, apiKey,
  );
  timings["round4"] = Date.now() - t4;
  timings["total"] = Date.now() - t0;
  logger.info({ ms: timings["round4"], total: timings["total"] }, "Round 4 complete — pipeline done");

  // ── Assemble final result ──────────────────────────────────────────────────
  const result: AnalysisResult = {
    safetyScore: recommendation.safetyScore,
    landingConfidence: recommendation.landingConfidence,
    hazardLevel: hazard.level,
    craterCount: craters.total,
    rockDensity: roughnessFinal.subIndex.rockContribution,
    averageSlope: slope.averageDegrees,
    terrainRoughness: roughnessFinal.index,
    dustLevel: roughnessFinal.dustLevel,
    recommendedZone: recommendation.recommendedZone,
    zones: zones.zones,
  };

  const debug: PipelineDebug = {
    preprocess, craters, rocks, shadows, terrain,
    slope, roughness: roughnessFinal, zones, hazard, timings,
  };

  return { result, debug };
}
