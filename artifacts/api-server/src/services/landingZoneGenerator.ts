/**
 * Stage 8 — Safe Landing Zone Generation
 *
 * Generates three candidate landing zones with accurate image-space coordinates
 * by sending the image back to the vision model with full context from all
 * prior stages. The model places zones on what it actually sees.
 */

import { callVision, clamp } from "./visionClient";
import type { CraterData } from "./craterDetector";
import type { RockData } from "./rockDetector";
import type { ShadowData } from "./shadowDetector";
import type { TerrainData } from "./terrainSegmentor";
import type { SlopeData } from "./slopeEstimator";
import type { RoughnessData } from "./roughnessEstimator";

export interface LandingZone {
  id: string;
  name: string;
  type: "safe" | "moderate" | "hazard";
  confidence: number;
  x: number;    // 0-1, image-space horizontal center
  y: number;    // 0-1, image-space vertical center
  radius: number;
}

export interface ZoneData {
  zones: LandingZone[];
  primaryZoneName: string;
}

function buildPrompt(
  craters: CraterData,
  rocks: RockData,
  shadows: ShadowData,
  terrain: TerrainData,
  slope: SlopeData,
  roughness: RoughnessData,
): string {
  return `You are a mission-critical landing zone analyst. Study this lunar image carefully and place three landing zone markers.

Full terrain analysis from previous stages:
- Craters: ${craters.total} total (${craters.large} large), coverage ${(craters.coverage * 100).toFixed(0)}%
  High-density crater region: (${craters.highDensityRegion.x.toFixed(2)}, ${craters.highDensityRegion.y.toFixed(2)}) — AVOID this area
- Rocks: density ${(rocks.density * 100).toFixed(0)}%
  Clearest rock-free area: (${rocks.clearestRegion.x.toFixed(2)}, ${rocks.clearestRegion.y.toFixed(2)}) — PREFER this area
  Rockiest area: (${rocks.highDensityRegion.x.toFixed(2)}, ${rocks.highDensityRegion.y.toFixed(2)}) — AVOID
- Shadows: ${(shadows.coverageFraction * 100).toFixed(0)}% coverage, primary shadow area: (${shadows.primaryRegion.x.toFixed(2)}, ${shadows.primaryRegion.y.toFixed(2)})
- Terrain: ${terrain.dominantType}, flat fraction ${(terrain.flatFraction * 100).toFixed(0)}%
  Flattest region center: (${terrain.flatRegionCenter.x.toFixed(2)}, ${terrain.flatRegionCenter.y.toFixed(2)}) — ideal for Zone Alpha
- Slope: ${slope.averageDegrees.toFixed(1)}° average, flattest area ~${slope.flatRegionSlope.toFixed(1)}°
- Roughness index: ${roughness.index.toFixed(2)} (${roughness.category})

Rules:
- Zone Alpha (safe): Place on the flattest, most rock-free, least-cratered area you can see
- Zone Beta (moderate): Place on an intermediate area — some obstacles but navigable
- Zone Gamma (hazard): Place on the most dangerous visible feature (dense craters / large boulders / deep shadows)
- Zones must not overlap
- Use normalized coordinates (0=top-left, 1=bottom-right)

Return ONLY raw JSON (no markdown):
{
  "zones": [
    { "id": "z1", "name": "Zone Alpha", "type": "safe",
      "confidence": <number 60–98>,
      "x": <number 0.05–0.95>, "y": <number 0.05–0.95>, "radius": <number 0.08–0.18> },
    { "id": "z2", "name": "Zone Beta", "type": "moderate",
      "confidence": <number 40–85>,
      "x": <number 0.05–0.95>, "y": <number 0.05–0.95>, "radius": <number 0.07–0.16> },
    { "id": "z3", "name": "Zone Gamma", "type": "hazard",
      "confidence": <number 30–75>,
      "x": <number 0.05–0.95>, "y": <number 0.05–0.95>, "radius": <number 0.06–0.14> }
  ]
}`;
}

function enforceNoOverlap(zones: LandingZone[]): LandingZone[] {
  // Simple minimum-distance enforcement: shift zones that are too close together
  const MIN_DIST = 0.22;
  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const dx = zones[j].x - zones[i].x;
      const dy = zones[j].y - zones[i].y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < MIN_DIST) {
        const angle = Math.atan2(dy, dx);
        const shift = (MIN_DIST - dist) / 2;
        zones[i].x = clamp(zones[i].x - Math.cos(angle) * shift, 0.08, 0.92, zones[i].x);
        zones[i].y = clamp(zones[i].y - Math.sin(angle) * shift, 0.08, 0.92, zones[i].y);
        zones[j].x = clamp(zones[j].x + Math.cos(angle) * shift, 0.08, 0.92, zones[j].x);
        zones[j].y = clamp(zones[j].y + Math.sin(angle) * shift, 0.08, 0.92, zones[j].y);
      }
    }
  }
  return zones;
}

export function parseZoneData(raw: Record<string, unknown>): ZoneData {
  const rawZones = Array.isArray(raw["zones"])
    ? (raw["zones"] as Array<Record<string, unknown>>)
    : [];

  const DEFAULTS = [
    { x: 0.28, y: 0.30, radius: 0.13, confidence: 88, type: "safe" as const },
    { x: 0.68, y: 0.50, radius: 0.10, confidence: 70, type: "moderate" as const },
    { x: 0.50, y: 0.72, radius: 0.08, confidence: 52, type: "hazard" as const },
  ];

  const zones: LandingZone[] = rawZones.slice(0, 3).map((z, i) => ({
    id: String(z["id"] ?? `z${i + 1}`),
    name: String(z["name"] ?? ["Zone Alpha", "Zone Beta", "Zone Gamma"][i]),
    type: (["safe", "moderate", "hazard"].includes(String(z["type"]))
      ? z["type"]
      : DEFAULTS[i].type) as LandingZone["type"],
    confidence: clamp(z["confidence"], 0, 100, DEFAULTS[i].confidence),
    x: clamp(z["x"], 0.05, 0.95, DEFAULTS[i].x),
    y: clamp(z["y"], 0.05, 0.95, DEFAULTS[i].y),
    radius: clamp(z["radius"], 0.06, 0.20, DEFAULTS[i].radius),
  }));

  // Pad with defaults if model returned fewer than 3
  while (zones.length < 3) {
    const i = zones.length;
    zones.push({ ...DEFAULTS[i], id: `z${i + 1}`, name: ["Zone Alpha", "Zone Beta", "Zone Gamma"][i] });
  }

  const safe = enforceNoOverlap(zones);
  const primary = safe.find(z => z.type === "safe");
  return { zones: safe, primaryZoneName: primary?.name ?? "Zone Alpha" };
}

export async function runLandingZoneGenerator(
  imageBase64: string,
  craters: CraterData,
  rocks: RockData,
  shadows: ShadowData,
  terrain: TerrainData,
  slope: SlopeData,
  roughness: RoughnessData,
  apiKey: string,
): Promise<ZoneData> {
  const prompt = buildPrompt(craters, rocks, shadows, terrain, slope, roughness);
  const raw = await callVision(imageBase64, prompt, apiKey, { maxTokens: 400 });
  return parseZoneData(raw);
}
