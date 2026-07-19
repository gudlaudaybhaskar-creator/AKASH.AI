/**
 * Stage 7 — Roughness Estimation
 *
 * Computes a terrain roughness index from crater density, rock density,
 * slope data, and shadow coverage. This is a deterministic computation
 * stage — it synthesises prior AI results without a new API call.
 */

import type { CraterData } from "./craterDetector";
import type { RockData } from "./rockDetector";
import type { ShadowData } from "./shadowDetector";
import type { SlopeData } from "./slopeEstimator";

export interface RoughnessData {
  index: number;         // 0-1, composite roughness (0=billiard-flat, 1=impassable)
  dustLevel: number;     // 0-1, estimated dust/regolith depth proxy
  subIndex: {
    craterContribution: number;
    rockContribution: number;
    slopeContribution: number;
    shadowContribution: number;
  };
  category: "smooth" | "moderately_rough" | "rough" | "very_rough";
}

export function runRoughnessEstimator(
  craters: CraterData,
  rocks: RockData,
  shadows: ShadowData,
  slope: SlopeData,
): RoughnessData {
  // Weighted composite of contributing factors
  const craterContrib = Math.min(1, craters.coverage * 2.0 + (craters.large / Math.max(craters.total, 1)) * 0.3);
  const rockContrib = Math.min(1, rocks.density * 1.5 + rocks.coverage * 0.5);
  const slopeContrib = Math.min(1, slope.averageDegrees / 20); // 20° = fully rough
  const shadowContrib = Math.min(1, shadows.coverageFraction * 1.2); // shadows indicate depth variation

  // Roughness index: weighted sum
  const index = Math.min(1, Math.max(0,
    craterContrib * 0.35 +
    rockContrib   * 0.30 +
    slopeContrib  * 0.25 +
    shadowContrib * 0.10,
  ));

  // Dust level: inverse of rock exposure + shadow depth proxy
  // Dusty regions tend to be flat (low rock), moderate shadow
  const dustLevel = Math.min(1, Math.max(0,
    (1 - rocks.density) * 0.4 +
    shadows.coverageFraction * 0.3 +
    (slope.averageDegrees < 5 ? 0.3 : 0.1),
  ));

  let category: RoughnessData["category"] = "smooth";
  if (index > 0.7) category = "very_rough";
  else if (index > 0.45) category = "rough";
  else if (index > 0.2) category = "moderately_rough";

  return {
    index: parseFloat(index.toFixed(3)),
    dustLevel: parseFloat(dustLevel.toFixed(3)),
    subIndex: {
      craterContribution: parseFloat(craterContrib.toFixed(3)),
      rockContribution: parseFloat(rockContrib.toFixed(3)),
      slopeContribution: parseFloat(slopeContrib.toFixed(3)),
      shadowContribution: parseFloat(shadowContrib.toFixed(3)),
    },
    category,
  };
}
