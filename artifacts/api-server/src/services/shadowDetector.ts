/**
 * Stage 4 — Shadow Detection
 *
 * Maps permanently or temporarily shadowed regions, which hide hazards,
 * and estimates shadow direction for slope inference.
 */

import { callVision, clamp, nested } from "./visionClient";

export interface ShadowData {
  coverageFraction: number;  // 0-1, fraction of image in shadow
  primaryDirection: "north" | "south" | "east" | "west" | "northeast" | "northwest" | "southeast" | "southwest";
  shadowAngleDeg: number;    // estimated sun elevation angle (lower = longer shadows = steeper slopes)
  permanentShadowFraction: number; // 0-1, fraction likely permanently shadowed (PSR)
  primaryRegion: { x: number; y: number; radius: number };
}

const PROMPT = `You are a shadow-analysis AI for lunar terrain assessment. Analyze the shadow patterns in this image to assess hazards and infer terrain slope.

Return ONLY raw JSON (no markdown):
{
  "coverageFraction": <number 0–1, fraction of total image area in shadow>,
  "primaryDirection": <"north" | "south" | "east" | "west" | "northeast" | "northwest" | "southeast" | "southwest", direction shadows fall>,
  "shadowAngleDeg": <number 0–90, estimated solar elevation angle in degrees; low = long shadows = steep terrain>,
  "permanentShadowFraction": <number 0–0.5, fraction likely in permanent shadow>,
  "primaryRegion": {
    "x": <number 0–1, center of largest shadow region, 0=left 1=right>,
    "y": <number 0–1, 0=top 1=bottom>,
    "radius": <number 0.05–0.5>
  }
}`;

const VALID_DIRECTIONS = new Set([
  "north", "south", "east", "west",
  "northeast", "northwest", "southeast", "southwest",
]);

export function parseShadowData(raw: Record<string, unknown>): ShadowData {
  const pr = nested(raw, "primaryRegion");
  const dir = String(raw["primaryDirection"] ?? "east");
  return {
    coverageFraction: clamp(raw["coverageFraction"], 0, 1, 0.15),
    primaryDirection: VALID_DIRECTIONS.has(dir) ? (dir as ShadowData["primaryDirection"]) : "east",
    shadowAngleDeg: clamp(raw["shadowAngleDeg"], 0, 90, 30),
    permanentShadowFraction: clamp(raw["permanentShadowFraction"], 0, 0.5, 0.02),
    primaryRegion: {
      x: clamp(pr["x"], 0.05, 0.95, 0.5),
      y: clamp(pr["y"], 0.05, 0.95, 0.5),
      radius: clamp(pr["radius"], 0.05, 0.5, 0.2),
    },
  };
}

export async function runShadowDetector(imageBase64: string, apiKey: string): Promise<ShadowData> {
  const raw = await callVision(imageBase64, PROMPT, apiKey, { maxTokens: 220 });
  return parseShadowData(raw);
}
