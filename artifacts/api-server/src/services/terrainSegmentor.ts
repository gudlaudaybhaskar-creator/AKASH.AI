/**
 * Stage 5 — Terrain Segmentation
 *
 * Classifies the surface into terrain types using crater, rock, and shadow
 * data from stages 2–4, then refines with a focused vision call.
 */

import { callVision, clamp, nested } from "./visionClient";
import type { CraterData } from "./craterDetector";
import type { RockData } from "./rockDetector";
import type { ShadowData } from "./shadowDetector";

export type TerrainType = "flat_mare" | "rough_highland" | "crater_floor" | "shadowed" | "mixed";

export interface TerrainSegment {
  type: TerrainType;
  x: number;
  y: number;
  width: number;
  height: number;
  suitability: "excellent" | "good" | "marginal" | "unsuitable";
}

export interface TerrainData {
  dominantType: TerrainType;
  flatFraction: number;      // 0-1
  roughFraction: number;     // 0-1
  craterFloorFraction: number;
  segments: TerrainSegment[];
  flatRegionCenter: { x: number; y: number };
}

function buildPrompt(craters: CraterData, rocks: RockData, shadows: ShadowData): string {
  return `You are a terrain classification AI. Segment this lunar surface image into terrain types for landing suitability.

Context from prior analysis:
- Crater coverage: ${(craters.coverage * 100).toFixed(0)}%, high-density at (${craters.highDensityRegion.x.toFixed(2)}, ${craters.highDensityRegion.y.toFixed(2)})
- Rock density: ${(rocks.density * 100).toFixed(0)}%, clearest area at (${rocks.clearestRegion.x.toFixed(2)}, ${rocks.clearestRegion.y.toFixed(2)})
- Shadow coverage: ${(shadows.coverageFraction * 100).toFixed(0)}%

Classify the terrain and find the flattest, safest area.

Return ONLY raw JSON (no markdown):
{
  "dominantType": <"flat_mare" | "rough_highland" | "crater_floor" | "shadowed" | "mixed">,
  "flatFraction": <number 0–1, fraction of image that is flat and landing-suitable>,
  "roughFraction": <number 0–1>,
  "craterFloorFraction": <number 0–1>,
  "flatRegionCenter": {
    "x": <number 0–1, center of the largest flat area, 0=left 1=right>,
    "y": <number 0–1, 0=top 1=bottom>
  },
  "segments": [
    { "type": "flat_mare", "x": <0–1>, "y": <0–1>, "width": <0–1>, "height": <0–1>, "suitability": "excellent" },
    { "type": "rough_highland", "x": <0–1>, "y": <0–1>, "width": <0–1>, "height": <0–1>, "suitability": "marginal" },
    { "type": "crater_floor", "x": <0–1>, "y": <0–1>, "width": <0–1>, "height": <0–1>, "suitability": "unsuitable" }
  ]
}`;
}

const VALID_TYPES = new Set(["flat_mare", "rough_highland", "crater_floor", "shadowed", "mixed"]);
const VALID_SUIT = new Set(["excellent", "good", "marginal", "unsuitable"]);

export function parseTerrainData(raw: Record<string, unknown>): TerrainData {
  const fc = nested(raw, "flatRegionCenter");
  const rawSegs = Array.isArray(raw["segments"]) ? (raw["segments"] as Array<Record<string, unknown>>) : [];

  const segments: TerrainSegment[] = rawSegs.slice(0, 6).map((s) => ({
    type: VALID_TYPES.has(String(s["type"])) ? (s["type"] as TerrainType) : "mixed",
    x: clamp(s["x"], 0, 0.9, 0.1),
    y: clamp(s["y"], 0, 0.9, 0.1),
    width: clamp(s["width"], 0.05, 0.9, 0.3),
    height: clamp(s["height"], 0.05, 0.9, 0.3),
    suitability: VALID_SUIT.has(String(s["suitability"])) ? (s["suitability"] as TerrainSegment["suitability"]) : "marginal",
  }));

  return {
    dominantType: VALID_TYPES.has(String(raw["dominantType"])) ? (raw["dominantType"] as TerrainType) : "mixed",
    flatFraction: clamp(raw["flatFraction"], 0, 1, 0.35),
    roughFraction: clamp(raw["roughFraction"], 0, 1, 0.35),
    craterFloorFraction: clamp(raw["craterFloorFraction"], 0, 1, 0.15),
    segments,
    flatRegionCenter: {
      x: clamp(fc["x"], 0.05, 0.95, 0.35),
      y: clamp(fc["y"], 0.05, 0.95, 0.35),
    },
  };
}

export async function runTerrainSegmentor(
  imageBase64: string,
  craters: CraterData,
  rocks: RockData,
  shadows: ShadowData,
  apiKey: string,
): Promise<TerrainData> {
  const raw = await callVision(imageBase64, buildPrompt(craters, rocks, shadows), apiKey, { maxTokens: 450 });
  return parseTerrainData(raw);
}
