/**
 * Tensor Utilities
 *
 * Helpers for creating, reading, and converting ONNX Runtime tensors.
 * All functions are synchronous and allocation-efficient.
 */

/**
 * Read a single float value from a tensor output by name.
 * Returns `fallback` if the tensor does not exist or has no data.
 */
export function readScalar(
  outputs: Record<string, { data: ArrayLike<number> }>,
  name: string,
  fallback = 0,
): number {
  const tensor = outputs[name];
  if (!tensor || tensor.data.length === 0) return fallback;
  return (tensor.data as Float32Array)[0] ?? fallback;
}

/**
 * Read a flat float array from a named output tensor.
 */
export function readFloatArray(
  outputs: Record<string, { data: ArrayLike<number> }>,
  name: string,
): Float32Array {
  const tensor = outputs[name];
  if (!tensor) return new Float32Array(0);
  return tensor.data instanceof Float32Array
    ? tensor.data
    : new Float32Array(Array.from(tensor.data));
}

/**
 * Read a 2-D float tensor as an array of rows.
 * Shape is [rows, cols].
 */
export function readMatrix(
  outputs: Record<string, { data: ArrayLike<number>; dims: number[] }>,
  name: string,
): number[][] {
  const tensor = outputs[name];
  if (!tensor || !tensor.dims || tensor.dims.length < 2) return [];
  const rows = tensor.dims[tensor.dims.length - 2]!;
  const cols = tensor.dims[tensor.dims.length - 1]!;
  const flat = tensor.data;
  const result: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      row.push((flat as ArrayLike<number>)[r * cols + c] ?? 0);
    }
    result.push(row);
  }
  return result;
}

/**
 * Apply softmax to a float array and return the result.
 */
export function softmax(logits: ArrayLike<number>): Float32Array {
  const arr = Array.from(logits);
  const maxVal = Math.max(...arr);
  const exps = arr.map(x => Math.exp(x - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0);
  return new Float32Array(exps.map(e => e / sum));
}

/**
 * Return the index of the maximum value in an array.
 */
export function argmax(arr: ArrayLike<number>): number {
  let maxIdx = 0;
  let maxVal = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    if ((arr as Float32Array)[i]! > maxVal) {
      maxVal = (arr as Float32Array)[i]!;
      maxIdx = i;
    }
  }
  return maxIdx;
}

/**
 * Clamp a number to [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Clamp and round to a finite integer.
 */
export function clampInt(value: number, min: number, max: number): number {
  return Math.floor(clamp(isFinite(value) ? value : min, min, max));
}
