/**
 * Device Manager
 *
 * Detects available hardware acceleration and returns the ordered list of
 * ONNX Runtime execution providers to try.  The first provider that succeeds
 * during session creation will be used; every subsequent provider is a fallback.
 *
 * Priority:
 *   CUDA (Linux/Windows with NVIDIA GPU)
 *   → CoreML (macOS)
 *   → DirectML (Windows)
 *   → CPU (always available)
 *
 * Override via environment variable:
 *   GPU_PROVIDER=cuda | coreml | directml | cpu
 */

import { logger } from "../lib/logger";

export type ExecutionProvider = "cuda" | "coreml" | "directml" | "cpu";

export interface DeviceInfo {
  providers: ExecutionProvider[];   // ordered: best first, CPU always last
  primary: ExecutionProvider;
  gpuAvailable: boolean;
  reason: string;
}

function detectProviders(): DeviceInfo {
  const forced = (process.env["GPU_PROVIDER"] ?? "").toLowerCase().trim() as ExecutionProvider | "";

  if (forced && forced !== "auto") {
    const providers: ExecutionProvider[] = forced === "cpu"
      ? ["cpu"]
      : [forced as ExecutionProvider, "cpu"];
    return {
      providers,
      primary: providers[0],
      gpuAvailable: forced !== "cpu",
      reason: `GPU_PROVIDER env override: ${forced}`,
    };
  }

  const platform = process.platform;
  const cudaDevices = process.env["CUDA_VISIBLE_DEVICES"] ?? "";
  const hasCudaEnv = cudaDevices !== "" && cudaDevices !== "-1";

  if (hasCudaEnv || platform === "linux") {
    // Linux with CUDA env hints → try CUDA
    const providers: ExecutionProvider[] = hasCudaEnv
      ? ["cuda", "cpu"]
      : ["cpu"];
    return {
      providers,
      primary: providers[0],
      gpuAvailable: hasCudaEnv,
      reason: hasCudaEnv
        ? `CUDA detected via CUDA_VISIBLE_DEVICES="${cudaDevices}"`
        : "Linux platform, no CUDA env → CPU only",
    };
  }

  if (platform === "darwin") {
    return {
      providers: ["coreml", "cpu"],
      primary: "coreml",
      gpuAvailable: true,
      reason: "macOS detected → CoreML (Apple Silicon / Metal)",
    };
  }

  if (platform === "win32") {
    return {
      providers: ["directml", "cpu"],
      primary: "directml",
      gpuAvailable: true,
      reason: "Windows detected → DirectML",
    };
  }

  return {
    providers: ["cpu"],
    primary: "cpu",
    gpuAvailable: false,
    reason: `Unknown platform (${platform}) → CPU fallback`,
  };
}

// Compute once at import time so all callers share the same result
const DEVICE_INFO = detectProviders();

export function getDeviceInfo(): DeviceInfo {
  return DEVICE_INFO;
}

export function getExecutionProviders(): ExecutionProvider[] {
  return DEVICE_INFO.providers;
}

export function logDeviceInfo(): void {
  logger.info(
    {
      primary: DEVICE_INFO.primary,
      providers: DEVICE_INFO.providers,
      gpuAvailable: DEVICE_INFO.gpuAvailable,
    },
    `Device: ${DEVICE_INFO.reason}`,
  );
}
