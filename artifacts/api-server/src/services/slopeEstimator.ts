/**
 * Stage 6 — Slope Estimation
 *
 * Estimates terrain slope using shadow geometry (photoclinometry proxy)
 * from the shadow detector and terrain segmentation results.
 * Uses a focused vision prompt to read shadow lengths relative to known
 * crater-size proxies, then applies a geometric model.
 */

import { callVision, clamp } from "./visionClient";
import type { ShadowData } from "./shadowDetector";
import type { TerrainData } from "./terrainSegmentor";

export interface SlopeData {
  averageDegrees: number;
  maxDegrees: number;
  flatRegionSlope: number;   // slope in the safest region
  slopeConfidence: number;   // 0-1
  slopeCategory: "gentle" | "moderate" | "steep" | "extreme";
}

function buildPrompt(shadows: ShadowData, terrain: TerrainData): string {
  return `You are a planetary terrain slope analyst using photoclinometry techniques.

Prior analysis context:
- Shadow coverage: ${(shadows.coverageFraction * 100).toFixed(0)}%
- Estimated solar elevation: ${shadows.shadowAngleDeg.toFixed(0)}°
- Shadow direction: ${shadows.primaryDirection}
- Dominant terrain type: ${terrain.dominantType}
- Flat fraction: ${(terrain.flatFraction * 100).toFixed(0)}%

Using the shadow lengths, crater rim shadows, and surface texture visible in the image, estimate terrain slope angles.

Return ONLY raw JSON (no markdown):
{
  "averageDegrees": <number 0–45, mean surface slope across the image>,
  "maxDegrees": <number 0–60, maximum slope in the steepest region>,
  "flatRegionSlope": <number 0–15, slope in the flattest/safest landing area>,
  "slopeConfidence": <number 0–1, confidence in this slope estimate>,
  "slopeCategory": <"gentle" | "moderate" | "steep" | "extreme">
}`;
}

const VALID_CATEGORIES = new Set(["gentle", "moderate", "steep", "extreme"]);

export function parseSlopeData(raw: Record<string, unknown>): SlopeData {
  const avg = clamp(raw["averageDegrees"], 0, 45, 3);
  const max = clamp(raw["maxDegrees"], 0, 60, avg * 2.5);
  const flat = clamp(raw["flatRegionSlope"], 0, 15, avg * 0.4);
  const cat = String(raw["slopeCategory"] ?? "gentle");
  return {
    averageDegrees: avg,
    maxDegrees: Math.max(max, avg),
    flatRegionSlope: Math.min(flat, avg),
    slopeConfidence: clamp(raw["slopeConfidence"], 0, 1, 0.7),
    slopeCategory: VALID_CATEGORIES.has(cat) ? (cat as SlopeData["slopeCategory"]) : "gentle",
  };
}

export async function runSlopeEstimator(
  imageBase64: string,
  shadows: ShadowData,
  terrain: TerrainData,
  apiKey: string,
): Promise<SlopeData> {
  const raw = await callVision(imageBase64, buildPrompt(shadows, terrain), apiKey, { maxTokens: 200 });
  return parseSlopeData(raw);
}
