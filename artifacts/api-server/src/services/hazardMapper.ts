/**
 * Stage 9 — Hazard Map Generation
 *
 * Produces a composite hazard classification from all prior analysis results.
 * Deterministic computation — no additional AI call needed.
 */

import type { CraterData } from "./craterDetector";
import type { RockData } from "./rockDetector";
import type { ShadowData } from "./shadowDetector";
import type { SlopeData } from "./slopeEstimator";
import type { RoughnessData } from "./roughnessEstimator";

export type HazardLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface HazardData {
  level: HazardLevel;
  score: number;  // 0-100, composite hazard score (0=no hazard, 100=impassable)
  subScores: {
    craterHazard: number;
    rockHazard: number;
    shadowHazard: number;
    slopeHazard: number;
    roughnessHazard: number;
  };
  primaryHazard: string;  // dominant hazard description
}

export function runHazardMapper(
  craters: CraterData,
  rocks: RockData,
  shadows: ShadowData,
  slope: SlopeData,
  roughness: RoughnessData,
): HazardData {
  // Normalise each factor to 0-100
  const craterHazard = Math.min(100,
    craters.coverage * 150 +                          // surface area blocked
    (craters.large / Math.max(craters.total, 1)) * 40 // proportion of large craters
  );

  const rockHazard = Math.min(100,
    rocks.density * 120 +
    Math.min(30, rocks.largeBoulderCount * 1.5)
  );

  // Shadow hazard: shadows hide obstacles; permanent shadow is severe
  const shadowHazard = Math.min(100,
    shadows.coverageFraction * 60 +
    shadows.permanentShadowFraction * 200
  );

  // Slope: ESA/NASA limit is 15°; >20° = HIGH; >30° = CRITICAL
  const slopeHazard = Math.min(100, (slope.averageDegrees / 30) * 100);

  const roughnessHazard = roughness.index * 100;

  // Weighted composite
  const score = Math.min(100, Math.max(0,
    craterHazard   * 0.30 +
    rockHazard     * 0.25 +
    slopeHazard    * 0.20 +
    roughnessHazard * 0.15 +
    shadowHazard   * 0.10,
  ));

  let level: HazardLevel = "LOW";
  if (score >= 70) level = "CRITICAL";
  else if (score >= 45) level = "HIGH";
  else if (score >= 22) level = "MODERATE";

  // Identify dominant hazard
  const candidates: Array<[string, number]> = [
    ["impact craters", craterHazard],
    ["surface rocks and boulders", rockHazard],
    ["steep slope", slopeHazard],
    ["terrain roughness", roughnessHazard],
    ["shadow obscuration", shadowHazard],
  ];
  candidates.sort((a, b) => b[1] - a[1]);
  const primaryHazard = candidates[0][0];

  return {
    level,
    score: parseFloat(score.toFixed(1)),
    subScores: {
      craterHazard: parseFloat(craterHazard.toFixed(1)),
      rockHazard: parseFloat(rockHazard.toFixed(1)),
      shadowHazard: parseFloat(shadowHazard.toFixed(1)),
      slopeHazard: parseFloat(slopeHazard.toFixed(1)),
      roughnessHazard: parseFloat(roughnessHazard.toFixed(1)),
    },
    primaryHazard,
  };
}
