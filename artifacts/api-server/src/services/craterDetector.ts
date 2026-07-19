/**
 * Stage 2 — Crater Detection
 *
 * Identifies and counts impact craters across the image, classifies by size,
 * and locates the highest-density region for hazard mapping.
 */

import { callVision, clamp, clampInt, nested } from "./visionClient";

export interface CraterData {
  total: number;
  large: number;    // prominent, dominant-feature scale
  medium: number;
  small: number;    // pits and minor depressions
  coverage: number; // 0-1, fraction of surface area occupied by crater interiors
  highDensityRegion: { x: number; y: number; radius: number };
}

const PROMPT = `You are a crater-detection AI for planetary landing safety. Analyze this lunar image and count all visible impact craters (circular depressions with raised rims).

Return ONLY raw JSON (no markdown):
{
  "total": <integer, all craters visible>,
  "large": <integer, large craters that dominate the landscape>,
  "medium": <integer, medium-sized craters>,
  "small": <integer, small pits and minor craters>,
  "coverage": <number 0–1, estimated fraction of image area covered by crater interiors>,
  "highDensityRegion": {
    "x": <number 0–1, horizontal center where craters are densest, 0=left 1=right>,
    "y": <number 0–1, vertical center where craters are densest, 0=top 1=bottom>,
    "radius": <number 0.08–0.45, relative radius of the high-density zone>
  }
}`;

export function parseCraterData(raw: Record<string, unknown>): CraterData {
  const hdr = nested(raw, "highDensityRegion");
  return {
    total: clampInt(raw["total"], 0, 5000, 80),
    large: clampInt(raw["large"], 0, 500, 5),
    medium: clampInt(raw["medium"], 0, 2000, 30),
    small: clampInt(raw["small"], 0, 3000, 45),
    coverage: clamp(raw["coverage"], 0, 0.95, 0.15),
    highDensityRegion: {
      x: clamp(hdr["x"], 0.05, 0.95, 0.55),
      y: clamp(hdr["y"], 0.05, 0.95, 0.60),
      radius: clamp(hdr["radius"], 0.07, 0.45, 0.25),
    },
  };
}

export async function runCraterDetector(imageBase64: string, apiKey: string): Promise<CraterData> {
  const raw = await callVision(imageBase64, PROMPT, apiKey, { maxTokens: 250 });
  return parseCraterData(raw);
}
