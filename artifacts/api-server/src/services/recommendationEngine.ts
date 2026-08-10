/**
 * Stage 10 — Landing Recommendation Engine
 *
 * Synthesises all prior stages into final mission-ready scores, confidence,
 * and the recommended landing zone string. Uses openrouter/free for the zone
 * description so it reads like a real mission briefing.
 */

import { callText, clamp } from "./visionClient";
import type { PreprocessResult } from "./preprocessor";
import type { CraterData } from "./craterDetector";
import type { RockData } from "./rockDetector";
import type { SlopeData } from "./slopeEstimator";
import type { RoughnessData } from "./roughnessEstimator";
import type { ZoneData } from "./landingZoneGenerator";
import type { HazardData } from "./hazardMapper";

export interface RecommendationResult {
  safetyScore: number;
  landingConfidence: number;
  recommendedZone: string;
}

function buildPrompt(
  preprocess: PreprocessResult,
  craters: CraterData,
  rocks: RockData,
  slope: SlopeData,
  roughness: RoughnessData,
  zones: ZoneData,
  hazard: HazardData,
): string {
  const safe = zones.zones.find(z => z.type === "safe");
  return `You are a mission commander AI finalizing landing recommendations for a lunar lander mission.

Full terrain analysis:
- Image: ${preprocess.imageDescription}
- Image quality: ${preprocess.quality}, lighting: ${preprocess.lightingCondition}
- Craters: ${craters.total} detected (${craters.large} large), surface coverage ${(craters.coverage * 100).toFixed(0)}%
- Rock density: ${(rocks.density * 100).toFixed(0)}%, ${rocks.largeBoulderCount} large boulders
- Slope: ${slope.averageDegrees.toFixed(1)}° average (${slope.slopeCategory})
- Roughness: ${roughness.index.toFixed(3)} (${roughness.category})
- Hazard level: ${hazard.level}, dominant hazard: ${hazard.primaryHazard}
- Primary safe zone: ${safe ? `at image position (${safe.x.toFixed(2)}, ${safe.y.toFixed(2)}), ${safe.confidence.toFixed(0)}% confidence` : "identified"}
- Terrain type: ${preprocess.dominantFeature}

Compute the final mission assessment. Return ONLY raw JSON (no markdown):
{
  "safetyScore": <number 0–100, overall landing site safety percentage>,
  "landingConfidence": <number 0–100, AI confidence in the landing recommendation>,
  "recommendedZone": <string, concise mission briefing name + location description, e.g. "Zone Alpha — Upper-left mare sector, slope <3°, minimal obstruction">
}`;
}

export function parseRecommendationResult(raw: Record<string, unknown>): RecommendationResult {
  return {
    safetyScore: clamp(raw["safetyScore"], 0, 100, 75),
    landingConfidence: clamp(raw["landingConfidence"], 0, 100, 80),
    recommendedZone: String(raw["recommendedZone"] ?? "Zone Alpha — Primary landing sector"),
  };
}

export async function runRecommendationEngine(
  preprocess: PreprocessResult,
  craters: CraterData,
  rocks: RockData,
  slope: SlopeData,
  roughness: RoughnessData,
  zones: ZoneData,
  hazard: HazardData,
  apiKey: string,
): Promise<RecommendationResult> {
  const prompt = buildPrompt(preprocess, craters, rocks, slope, roughness, zones, hazard);
  const raw = await callText(prompt, apiKey, { maxTokens: 250 });
  return parseRecommendationResult(raw);
}
