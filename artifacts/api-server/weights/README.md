# LunaVision AI — Model Weights

Drop trained ONNX model files into this directory.
The server scans this folder on startup and loads every model it finds.
No restart required during development — the registry re-initialises on each
`npm run dev` cycle.

## Expected models

| File | Stage | Input shape | Output |
|------|-------|-------------|--------|
| `crater_detection.onnx` | Stage 2 | `[1, 3, 512, 512]` | `count(f32), boxes(f32[N,4]), coverage(f32)` |
| `terrain_classification.onnx` | Stage 5 | `[1, 3, 224, 224]` | `class_probs(f32[5])` |
| `landing_zone.onnx` | Stage 8 | `[1, 3, 512, 512]` | `zones(f32[3,5])` — each row: `[x, y, radius, confidence, type_idx]` |

## Normalisation

All models expect **float32 pixels normalised with ImageNet statistics** unless
`manifest.json` specifies `"normalisation": "unit"` (divide by 255 only).

- ImageNet mean : `[0.485, 0.456, 0.406]`
- ImageNet std  : `[0.229, 0.224, 0.225]`

Preprocessing is handled automatically by `src/utils/imagePreprocessor.ts`.

## GPU / CPU

The runtime selects the best available execution provider in this order:
1. **CUDA** — set `GPU_PROVIDER=cuda` or ensure `CUDA_VISIBLE_DEVICES` is set
2. **CoreML** — automatic on macOS
3. **DirectML** — automatic on Windows
4. **CPU** — always-available fallback

Set `GPU_PROVIDER=cpu` to force CPU regardless of available hardware.

## Fallback behaviour

If a model file is absent the pipeline stage silently falls back to the
OpenRouter vision API. The app works without any weights.
