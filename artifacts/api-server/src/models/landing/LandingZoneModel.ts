/**
 * LandingZoneModel — Stage 8
 *
 * Expected ONNX output:
 *   "zones" : float32[3, 5]
 *             Each row represents one zone: [x, y, radius, confidence, type_index]
 *               x, y      — normalised image-space center (0-1)
 *               radius    — normalised radius (0-1)
 *               confidence— 0-100
 *               type_index— 0=safe, 1=moderate, 2=hazard
 *
 * Drop `weights/landing_zone.onnx` to activate.
 */

import { BaseModel } from "../BaseModel";
import { OnnxSession } from "../OnnxModel";
import { preprocessImage } from "../../utils/imagePreprocessor";
import { readMatrix, clamp } from "../../utils/tensorUtils";
import {
  type ModelManifestEntry,
  type LandingZoneModelOutput,
  ZONE_TYPES,
} from "../types";

const ZONE_NAMES = ["Zone Alpha", "Zone Beta", "Zone Gamma"];
const ZONE_DEFAULTS: Array<{ type: "safe" | "moderate" | "hazard"; x: number; y: number; r: number }> = [
  { type: "safe",     x: 0.28, y: 0.30, r: 0.13 },
  { type: "moderate", x: 0.68, y: 0.50, r: 0.10 },
  { type: "hazard",   x: 0.50, y: 0.72, r: 0.08 },
];

export class LandingZoneModel extends BaseModel {
  readonly id = "landing_zone";
  private onnx = new OnnxSession();

  private inputName = "image";
  private inputW = 512;
  private inputH = 512;
  private normalisation: "imagenet" | "unit" = "imagenet";

  async load(entry: ModelManifestEntry, weightsPath: string): Promise<void> {
    this._status = "loading";
    this.inputName = entry.inputName;
    this.inputW = entry.inputShape[3];
    this.inputH = entry.inputShape[2];
    this.normalisation = entry.normalisation;

    try {
      await this.onnx.load(weightsPath);
      this.setReady(weightsPath, this.onnx.device);
    } catch (err) {
      this.setError(err);
      throw err;
    }
  }

  async infer(imageBuffer: Buffer): Promise<LandingZoneModelOutput> {
    return this.cachedRun(imageBuffer, () => this._infer(imageBuffer));
  }

  private async _infer(imageBuffer: Buffer): Promise<LandingZoneModelOutput> {
    const { data, shape } = await preprocessImage(imageBuffer, {
      width: this.inputW,
      height: this.inputH,
      normalisation: this.normalisation,
    });

    const inputTensor = await OnnxSession.makeTensor(data, shape);
    const outputs = await this.onnx.run({ [this.inputName]: inputTensor as never });

    // Parse float32[3, 5] zones tensor
    const matrix = readMatrix(outputs as never, "zones"); // [[x,y,r,conf,type], …]

    const zones = matrix.slice(0, 3).map((row, i) => {
      const def = ZONE_DEFAULTS[i]!;
      const typeIdx = Math.round(clamp(row[4] ?? i, 0, 2));
      return {
        x: clamp(row[0] ?? def.x, 0.05, 0.95),
        y: clamp(row[1] ?? def.y, 0.05, 0.95),
        radius: clamp(row[2] ?? def.r, 0.06, 0.20),
        confidence: clamp((row[3] ?? (90 - i * 15)), 0, 100),
        type: (ZONE_TYPES[typeIdx] ?? def.type) as "safe" | "moderate" | "hazard",
        name: ZONE_NAMES[i] ?? `Zone ${i + 1}`,
      };
    });

    // Pad if the model returned fewer than 3 rows
    while (zones.length < 3) {
      const i = zones.length;
      const def = ZONE_DEFAULTS[i]!;
      zones.push({
        x: def.x, y: def.y, radius: def.r,
        confidence: 90 - i * 15,
        type: def.type,
        name: ZONE_NAMES[i] ?? `Zone ${i + 1}`,
      });
    }

    return { zones };
  }
}
