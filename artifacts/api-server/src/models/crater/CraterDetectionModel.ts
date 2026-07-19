/**
 * CraterDetectionModel — Stage 2
 *
 * Expected ONNX outputs (defined in weights/manifest.json):
 *   "count"    : float32[1]       — total crater count
 *   "boxes"    : float32[N, 4]    — normalised XYWH boxes (0-1)
 *   "coverage" : float32[1]       — fraction of image covered by crater interiors
 *
 * If the model is not present the pipeline falls back to the OpenRouter
 * vision call in services/craterDetector.ts — no action required.
 *
 * Drop `weights/crater_detection.onnx` to activate this stage locally.
 */

import { BaseModel } from "../BaseModel";
import { OnnxSession } from "../OnnxModel";
import { preprocessImage } from "../../utils/imagePreprocessor";
import { readScalar, readMatrix, clamp, clampInt } from "../../utils/tensorUtils";
import type {
  ModelManifestEntry,
  CraterModelOutput,
} from "../types";

export class CraterDetectionModel extends BaseModel {
  readonly id = "crater_detection";
  private onnx = new OnnxSession();

  // Loaded from manifest entry at runtime
  private inputName = "image";
  private inputW = 512;
  private inputH = 512;
  private normalisation: "imagenet" | "unit" = "imagenet";

  async load(entry: ModelManifestEntry, weightsPath: string): Promise<void> {
    this._status = "loading";
    this.inputName = entry.inputName;
    this.inputW = entry.inputShape[3]; // NCHW: width is dim[3]
    this.inputH = entry.inputShape[2]; // height is dim[2]
    this.normalisation = entry.normalisation;

    try {
      await this.onnx.load(weightsPath);
      this.setReady(weightsPath, this.onnx.device);
    } catch (err) {
      this.setError(err);
      throw err;
    }
  }

  async infer(imageBuffer: Buffer): Promise<CraterModelOutput> {
    return this.cachedRun(imageBuffer, () => this._infer(imageBuffer));
  }

  private async _infer(imageBuffer: Buffer): Promise<CraterModelOutput> {
    const { data, shape } = await preprocessImage(imageBuffer, {
      width: this.inputW,
      height: this.inputH,
      normalisation: this.normalisation,
    });

    const inputTensor = await OnnxSession.makeTensor(data, shape);
    const outputs = await this.onnx.run({ [this.inputName]: inputTensor as never });

    // ── Parse outputs ────────────────────────────────────────────────────────

    const count   = clampInt(readScalar(outputs as never, "count", 100), 0, 5000);
    const coverage = clamp(readScalar(outputs as never, "coverage", 0.15), 0, 1);

    // Parse bounding boxes (float32[N, 4]) — XYWH normalised
    const boxMatrix = readMatrix(outputs as never, "boxes");
    const boxes = boxMatrix
      .filter(row => row.length >= 4)
      .map(([x = 0, y = 0, w = 0, h = 0]) => ({
        x: clamp(x, 0, 1),
        y: clamp(y, 0, 1),
        w: clamp(w, 0, 1),
        h: clamp(h, 0, 1),
      }));

    // Derive high-density region: centroid of all boxes or centre of image
    const highDensityRegion = boxes.length > 0
      ? {
          x: clamp(boxes.reduce((s, b) => s + b.x + b.w / 2, 0) / boxes.length, 0.05, 0.95),
          y: clamp(boxes.reduce((s, b) => s + b.y + b.h / 2, 0) / boxes.length, 0.05, 0.95),
          radius: clamp(Math.sqrt(coverage) * 0.5, 0.08, 0.45),
        }
      : { x: 0.55, y: 0.60, radius: 0.25 };

    // Classify by box area into large / medium / small
    const areaSorted = boxes
      .map(b => b.w * b.h)
      .sort((a, b) => b - a);
    const large  = areaSorted.filter(a => a > 0.015).length;
    const medium = areaSorted.filter(a => a > 0.003 && a <= 0.015).length;
    const small  = Math.max(0, count - large - medium);

    return { craterCount: count, coverage, boxes, highDensityRegion,
             // Legacy compatibility fields used by parseCraterData
             total: count, large, medium, small } as CraterModelOutput & {
               total: number; large: number; medium: number; small: number;
             };
  }
}
