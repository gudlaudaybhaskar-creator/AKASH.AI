/**
 * TerrainClassificationModel — Stage 5
 *
 * Expected ONNX outputs:
 *   "class_probs"  : float32[5]   — softmax probabilities for the 5 terrain classes
 *                                   [flat_mare, rough_highland, crater_floor, shadowed, mixed]
 *   "flat_fraction": float32[1]   — fraction of image that is flat / landing-suitable
 *   "flat_center"  : float32[2]   — [x, y] normalised center of the flattest region
 *
 * Drop `weights/terrain_classification.onnx` to activate.
 */

import { BaseModel } from "../BaseModel";
import { OnnxSession } from "../OnnxModel";
import { preprocessImage } from "../../utils/imagePreprocessor";
import {
  readScalar,
  readFloatArray,
  softmax,
  argmax,
  clamp,
} from "../../utils/tensorUtils";
import {
  type ModelManifestEntry,
  type TerrainModelOutput,
  TERRAIN_CLASSES,
} from "../types";

export class TerrainClassificationModel extends BaseModel {
  readonly id = "terrain_classification";
  private onnx = new OnnxSession();

  private inputName = "image";
  private inputW = 224;
  private inputH = 224;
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

  async infer(imageBuffer: Buffer): Promise<TerrainModelOutput> {
    return this.cachedRun(imageBuffer, () => this._infer(imageBuffer));
  }

  private async _infer(imageBuffer: Buffer): Promise<TerrainModelOutput> {
    const { data, shape } = await preprocessImage(imageBuffer, {
      width: this.inputW,
      height: this.inputH,
      normalisation: this.normalisation,
    });

    const inputTensor = await OnnxSession.makeTensor(data, shape);
    const outputs = await this.onnx.run({ [this.inputName]: inputTensor as never });

    // ── class probabilities ──────────────────────────────────────────────────
    const rawProbs = readFloatArray(outputs as never, "class_probs");
    const classProbs = rawProbs.length === 5
      ? rawProbs
      : softmax(rawProbs.length > 0 ? rawProbs : new Float32Array(5).fill(0.2));

    const dominantIdx = argmax(classProbs);
    const dominantClass = TERRAIN_CLASSES[dominantIdx] ?? "mixed";

    // ── flat fraction ────────────────────────────────────────────────────────
    const flatFraction = readScalar(outputs as never, "flat_fraction",
      // fallback: use flat_mare probability
      classProbs[0] ?? 0.3,
    );

    // ── flat region center ───────────────────────────────────────────────────
    const flatCenterRaw = readFloatArray(outputs as never, "flat_center");
    const flatRegionCenter = flatCenterRaw.length >= 2
      ? {
          x: clamp(flatCenterRaw[0] ?? 0.35, 0.05, 0.95),
          y: clamp(flatCenterRaw[1] ?? 0.35, 0.05, 0.95),
        }
      : { x: 0.35, y: 0.35 };

    return {
      dominantClass,
      classProbs,
      flatFraction: clamp(flatFraction, 0, 1),
      flatRegionCenter,
    };
  }
}
