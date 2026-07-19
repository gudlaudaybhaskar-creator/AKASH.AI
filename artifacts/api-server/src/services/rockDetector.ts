/**
 * Stage 3 — Rock & Boulder Detection
 *
 * Estimates the density and distribution of surface rocks and boulders,
 * which are primary obstacles for lander deployment.
 */

import { callVision, clamp, clampInt, nested } from "./visionClient";

export interface RockData {
  density: number;       // 0-1, fraction of surface covered by rocks/boulders
  largeBoulderCount: number;
  coverage: number;      // 0-1, similar to density but area-weighted
  highDensityRegion: { x: number; y: number; radius: number };
  clearestRegion: { x: number; y: number; radius: number }; // best rock-free area
}

const PROMPT = `You are a boulder-detection AI for lunar landing safety. Analyze this image for rocks, boulders, and surface debris that would obstruct a spacecraft lander.

Return ONLY raw JSON (no markdown):
{
  "density": <number 0–1, fraction of visible surface covered by rocks/boulders>,
  "largeBoulderCount": <integer, large boulders that pose direct lander hazard>,
  "coverage": <number 0–1, area-weighted rock coverage>,
  "highDensityRegion": {
    "x": <number 0–1, center of the rockiest area, 0=left 1=right>,
    "y": <number 0–1, center of the rockiest area, 0=top 1=bottom>,
    "radius": <number 0.05–0.40>
  },
  "clearestRegion": {
    "x": <number 0–1, center of the most rock-free area>,
    "y": <number 0–1>,
    "radius": <number 0.08–0.40>
  }
}`;

export function parseRockData(raw: Record<string, unknown>): RockData {
  const hdr = nested(raw, "highDensityRegion");
  const clr = nested(raw, "clearestRegion");
  return {
    density: clamp(raw["density"], 0, 1, 0.2),
    largeBoulderCount: clampInt(raw["largeBoulderCount"], 0, 999, 10),
    coverage: clamp(raw["coverage"], 0, 1, 0.2),
    highDensityRegion: {
      x: clamp(hdr["x"], 0.05, 0.95, 0.65),
      y: clamp(hdr["y"], 0.05, 0.95, 0.65),
      radius: clamp(hdr["radius"], 0.05, 0.40, 0.2),
    },
    clearestRegion: {
      x: clamp(clr["x"], 0.05, 0.95, 0.30),
      y: clamp(clr["y"], 0.05, 0.95, 0.35),
      radius: clamp(clr["radius"], 0.07, 0.40, 0.18),
    },
  };
}

export async function runRockDetector(imageBase64: string, apiKey: string): Promise<RockData> {
  const raw = await callVision(imageBase64, PROMPT, apiKey, { maxTokens: 250 });
  return parseRockData(raw);
}
