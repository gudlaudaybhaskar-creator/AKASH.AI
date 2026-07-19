/**
 * Image Preprocessor
 *
 * Converts a raw image buffer into a normalised Float32 tensor ready for ONNX
 * model inference.  Handles resizing, channel ordering (NCHW), and two common
 * normalisation strategies.
 *
 * Requires: sharp (externalized in build — must be installed separately)
 */

import { logger } from "../lib/logger";

export type NormalisationStrategy = "imagenet" | "unit";

// ImageNet statistics (mean and std per RGB channel)
const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD  = [0.229, 0.224, 0.225];

export interface PreprocessOptions {
  width: number;
  height: number;
  normalisation: NormalisationStrategy;
  /** If true, output shape is [1, C, H, W] (default). False → [1, H, W, C]. */
  nchw?: boolean;
}

export interface PreprocessResult {
  data: Float32Array;        // normalised pixel data
  shape: [number, number, number, number]; // [batch, C, H, W] or [batch, H, W, C]
  originalWidth: number;
  originalHeight: number;
}

/**
 * Preprocess a raw image buffer (JPEG/PNG/WebP/etc.) into a Float32Array
 * suitable for ONNX Runtime input.
 */
export async function preprocessImage(
  imageBuffer: Buffer,
  opts: PreprocessOptions,
): Promise<PreprocessResult> {
  const { width, height, normalisation, nchw = true } = opts;

  // Dynamic import so the module is only loaded when actually needed
  let sharp: typeof import("sharp");
  try {
    sharp = (await import("sharp")).default as unknown as typeof import("sharp");
  } catch {
    throw new Error(
      "sharp is not installed. Run: pnpm add sharp --filter @workspace/api-server",
    );
  }

  // Decode, resize, and extract raw RGB bytes
  const { data: rawPixels, info } = await sharp(imageBuffer)
    .resize(width, height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  logger.debug(
    { originalW: info.width, originalH: info.height, targetW: width, targetH: height, channels: info.channels },
    "Image preprocessed",
  );

  const channels = 3;
  const pixelCount = width * height;
  const totalValues = channels * pixelCount;
  const tensor = new Float32Array(totalValues);

  if (nchw) {
    // NCHW: channel-first layout — [R plane][G plane][B plane]
    for (let px = 0; px < pixelCount; px++) {
      const srcBase = px * channels;
      const r = (rawPixels[srcBase]!     / 255);
      const g = (rawPixels[srcBase + 1]! / 255);
      const b = (rawPixels[srcBase + 2]! / 255);

      if (normalisation === "imagenet") {
        tensor[px]                  = (r - IMAGENET_MEAN[0]!) / IMAGENET_STD[0]!;
        tensor[pixelCount + px]     = (g - IMAGENET_MEAN[1]!) / IMAGENET_STD[1]!;
        tensor[2 * pixelCount + px] = (b - IMAGENET_MEAN[2]!) / IMAGENET_STD[2]!;
      } else {
        // unit: simple 0-1 normalisation
        tensor[px]                  = r;
        tensor[pixelCount + px]     = g;
        tensor[2 * pixelCount + px] = b;
      }
    }
  } else {
    // NHWC: interleaved layout
    for (let px = 0; px < pixelCount; px++) {
      const srcBase = px * channels;
      const r = (rawPixels[srcBase]!     / 255);
      const g = (rawPixels[srcBase + 1]! / 255);
      const b = (rawPixels[srcBase + 2]! / 255);
      const dstBase = px * channels;

      if (normalisation === "imagenet") {
        tensor[dstBase]     = (r - IMAGENET_MEAN[0]!) / IMAGENET_STD[0]!;
        tensor[dstBase + 1] = (g - IMAGENET_MEAN[1]!) / IMAGENET_STD[1]!;
        tensor[dstBase + 2] = (b - IMAGENET_MEAN[2]!) / IMAGENET_STD[2]!;
      } else {
        tensor[dstBase]     = r;
        tensor[dstBase + 1] = g;
        tensor[dstBase + 2] = b;
      }
    }
  }

  const shape: [number, number, number, number] = nchw
    ? [1, channels, height, width]
    : [1, height, width, channels];

  return { data: tensor, shape, originalWidth: info.width, originalHeight: info.height };
}

/**
 * Decode a base64 string directly to a preprocessed tensor.
 * Convenience wrapper used by model inference methods.
 */
export async function preprocessBase64(
  base64: string,
  opts: PreprocessOptions,
): Promise<PreprocessResult> {
  const buf = Buffer.from(base64, "base64");
  return preprocessImage(buf, opts);
}
