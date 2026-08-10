import { callVision, extractJSON, nested } from "./visionClient";
import { parsePreprocessResult, type PreprocessResult } from "./preprocessor";
import { parseCraterData, type CraterData } from "./craterDetector";
import { parseRockData, type RockData } from "./rockDetector";
import { parseShadowData, type ShadowData } from "./shadowDetector";
import { parseTerrainData, type TerrainData } from "./terrainSegmentor";
import { parseSlopeData, type SlopeData } from "./slopeEstimator";
import { parseZoneData, type ZoneData } from "./landingZoneGenerator";

export interface UnifiedAnalysisResult {
  preprocess: PreprocessResult;
  craters: CraterData;
  rocks: RockData;
  shadows: ShadowData;
  terrain: TerrainData;
  slope: SlopeData;
  zones: ZoneData;
}

const UNIFIED_PROMPT = `You are Nova AI, an advanced AI for planetary landing safety. 
Analyze this lunar image and provide a comprehensive terrain assessment.

Return ONLY raw JSON (no markdown). The JSON must exactly match this structure:
{
  "preprocess": {
    "isLunarSurface": <boolean>,
    "quality": <"good" | "fair" | "poor">,
    "lightingCondition": <"bright" | "moderate" | "shadowed">,
    "dominantFeature": <"craters" | "mare" | "highland" | "mixed">,
    "imageDescription": <string, brief 1-sentence description>,
    "confidenceFactor": <number 0-1>
  },
  "craters": {
    "total": <integer>, "large": <integer>, "medium": <integer>, "small": <integer>,
    "coverage": <number 0-1>,
    "highDensityRegion": { "x": <0-1>, "y": <0-1>, "radius": <0.08-0.45> }
  },
  "rocks": {
    "density": <number 0-1>, "largeBoulderCount": <integer>, "coverage": <number 0-1>,
    "highDensityRegion": { "x": <0-1>, "y": <0-1>, "radius": <0.05-0.40> },
    "clearestRegion": { "x": <0-1>, "y": <0-1>, "radius": <0.08-0.40> }
  },
  "shadows": {
    "coverageFraction": <number 0-1>,
    "primaryDirection": <"north" | "south" | "east" | "west" | "northeast" | "northwest" | "southeast" | "southwest">,
    "shadowAngleDeg": <number 0-90>, "permanentShadowFraction": <number 0-0.5>,
    "primaryRegion": { "x": <0-1>, "y": <0-1>, "radius": <0.05-0.5> }
  },
  "terrain": {
    "dominantType": <"flat_mare" | "rough_highland" | "crater_floor" | "shadowed" | "mixed">,
    "flatFraction": <0-1>, "roughFraction": <0-1>, "craterFloorFraction": <0-1>,
    "flatRegionCenter": { "x": <0-1>, "y": <0-1> },
    "segments": [ { "type": "flat_mare", "x": <0-1>, "y": <0-1>, "width": <0-1>, "height": <0-1>, "suitability": "excellent" } ]
  },
  "slope": {
    "averageDegrees": <0-45>, "maxDegrees": <0-60>, "flatRegionSlope": <0-15>,
    "slopeConfidence": <0-1>, "slopeCategory": <"gentle" | "moderate" | "steep" | "extreme">
  },
  "zones": {
    "zones": [
      { "id": "z1", "name": "Zone Alpha", "type": "safe", "confidence": <60-100>, "x": <0-1>, "y": <0-1>, "radius": <0.08-0.18> },
      { "id": "z2", "name": "Zone Beta", "type": "moderate", "confidence": <40-85>, "x": <0-1>, "y": <0-1>, "radius": <0.08-0.18> },
      { "id": "z3", "name": "Zone Gamma", "type": "hazard", "confidence": <30-75>, "x": <0-1>, "y": <0-1>, "radius": <0.08-0.18> }
    ]
  }
}`;

export async function runUnifiedAnalyzer(imageBase64: string, apiKey: string): Promise<UnifiedAnalysisResult> {
  const raw = await callVision(imageBase64, UNIFIED_PROMPT, apiKey, { maxTokens: 1500 });
  
  return {
    preprocess: parsePreprocessResult(nested(raw, "preprocess")),
    craters: parseCraterData(nested(raw, "craters")),
    rocks: parseRockData(nested(raw, "rocks")),
    shadows: parseShadowData(nested(raw, "shadows")),
    terrain: parseTerrainData(nested(raw, "terrain")),
    slope: parseSlopeData(nested(raw, "slope")),
    zones: parseZoneData(nested(raw, "zones")),
  };
}
