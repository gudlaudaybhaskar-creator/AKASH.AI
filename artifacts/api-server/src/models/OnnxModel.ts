/**
 * OnnxModel — ONNX Runtime session wrapper.
 *
 * Handles:
 *   - Dynamic import of onnxruntime-node (native module, externalized from bundle)
 *   - Execution provider selection with CPU fallback
 *   - Single-session lifetime (loaded once, reused for all requests)
 *   - Typed run() that accepts and returns named tensors
 *
 * Concrete models extend BaseModel and delegate to an OnnxModel instance for
 * the low-level ONNX session management.
 */

import { getExecutionProviders } from "../utils/deviceManager";
import { logger } from "../lib/logger";

// Lazily loaded so the import only happens the first time a model actually loads.
// onnxruntime-node is a native module — it must be externalized from the esbuild
// bundle (already configured in build.mjs).
let _ort: typeof import("onnxruntime-node") | null = null;

async function getOrt(): Promise<typeof import("onnxruntime-node")> {
  if (!_ort) {
    _ort = await import("onnxruntime-node");
  }
  return _ort;
}

// Re-export Tensor type alias so callers don't need to import ort directly
export type OrtTensor = import("onnxruntime-node").Tensor;
export type OrtSession = import("onnxruntime-node").InferenceSession;

export class OnnxSession {
  private session: OrtSession | null = null;
  private activeDevice: string = "none";

  get isReady(): boolean {
    return this.session !== null;
  }

  get device(): string {
    return this.activeDevice;
  }

  /**
   * Create the InferenceSession from a weights file path.
   * Tries each execution provider in priority order; CPU is always the last resort.
   */
  async load(weightsPath: string): Promise<void> {
    const ort = await getOrt();
    const providers = getExecutionProviders();
    const providerNames = providers as string[];

    logger.info(
      { weightsPath, providers: providerNames },
      "Loading ONNX session",
    );

    // onnxruntime-node will silently fall through to the next provider if one
    // fails to initialise, but we try the full list explicitly for clear logging.
    this.session = await ort.InferenceSession.create(weightsPath, {
      executionProviders: providerNames,
      graphOptimizationLevel: "all",
      enableCpuMemArena: true,
      enableMemPattern: true,
    });

    // Inspect which provider was actually selected
    this.activeDevice = providers[0] ?? "cpu";
    logger.info({ weightsPath, device: this.activeDevice }, "ONNX session ready");
  }

  /**
   * Run inference.
   * Returns a plain Record so callers don't need ort types beyond OrtTensor.
   */
  async run(
    inputs: Record<string, OrtTensor>,
  ): Promise<Record<string, OrtTensor>> {
    if (!this.session) {
      throw new Error("ONNX session not loaded — call load() first");
    }
    const result = await this.session.run(inputs);
    return result as unknown as Record<string, OrtTensor>;
  }

  /**
   * Build an ONNX float32 tensor from a typed array and shape.
   */
  static async makeTensor(
    data: Float32Array,
    shape: number[],
  ): Promise<OrtTensor> {
    const ort = await getOrt();
    return new ort.Tensor("float32", data, shape);
  }
}
