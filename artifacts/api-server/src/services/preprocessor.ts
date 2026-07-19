/**
 * Stage 1 — Image Preprocessing
 *
 * Validates the image is a lunar surface photograph, assesses quality,
 * and extracts contextual metadata used by downstream stages.
 */

import { callVision, clamp } from "./visionClient";

export interface PreprocessResult {
  isLunarSurface: boolean;
  quality: "good" | "fair" | "poor";
  lightingCondition: "bright" | "moderate" | "shadowed";
  dominantFeature: "craters" | "mare" | "highland" | "mixed";
  imageDescription: string;
  confidenceFactor: number; // 0-1 modifier applied to downstream confidence
}

const PROMPT = `You are a planetary science image analyst. Assess this image for automated lunar terrain analysis.

Return ONLY raw JSON (no markdown, no fences):
{
  "isLunarSurface": <boolean>,
  "quality": <"good" | "fair" | "poor">,
  "lightingCondition": <"bright" | "moderate" | "shadowed">,
  "dominantFeature": <"craters" | "mare" | "highland" | "mixed">,
  "imageDescription": <string, one sentence factual description of visible terrain>,
  "confidenceFactor": <number 0.5–1.0, analysis reliability given image quality and lighting>
}`;

export function parsePreprocessResult(raw: Record<string, unknown>): PreprocessResult {
  const validQ = new Set(["good", "fair", "poor"]);
  const validL = new Set(["bright", "moderate", "shadowed"]);
  const validD = new Set(["craters", "mare", "highland", "mixed"]);

  return {
    isLunarSurface: raw["isLunarSurface"] !== false,
    quality: validQ.has(String(raw["quality"])) ? (raw["quality"] as PreprocessResult["quality"]) : "fair",
    lightingCondition: validL.has(String(raw["lightingCondition"])) ? (raw["lightingCondition"] as PreprocessResult["lightingCondition"]) : "moderate",
    dominantFeature: validD.has(String(raw["dominantFeature"])) ? (raw["dominantFeature"] as PreprocessResult["dominantFeature"]) : "mixed",
    imageDescription: String(raw["imageDescription"] ?? "Lunar surface terrain"),
    confidenceFactor: clamp(raw["confidenceFactor"], 0.4, 1.0, 0.8),
  };
}

export async function runPreprocessor(imageBase64: string, apiKey: string): Promise<PreprocessResult> {
  const raw = await callVision(imageBase64, PROMPT, apiKey, { maxTokens: 200 });
  return parsePreprocessResult(raw);
}
