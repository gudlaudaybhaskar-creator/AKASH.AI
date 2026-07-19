---
name: LunaVision AI architecture
description: Mobile app + API server architecture decisions for the LunaVision AI lunar landing analysis app.
---

## Key decisions

- Expo mobile artifact at `artifacts/mobile`, API server at `artifacts/api-server`
- Backend routes `/api/analyse`, `/api/chat`, `/api/report` in `artifacts/api-server/src/routes/lunavision.ts`
- Image sent as base64 JSON (not multipart) — avoids multer, compatible with express.json()
- `OPENROUTER_API_KEY` is server-side only; client never sees it
- All three endpoints degrade gracefully to simulation/templates when key is absent

## Model infrastructure (AI-ready backend)

### Folder layout
```
artifacts/api-server/
  weights/            ← drop .onnx files here; server loads on next restart
    manifest.json     ← catalog of expected models (id, file, inputShape, outputNames, normalisation)
    README.md         ← operator guide
  src/
    models/
      types.ts        ← all model + pipeline I/O interfaces
      BaseModel.ts    ← abstract base; owns cache, lifecycle, error handling
      OnnxModel.ts    ← ONNX Runtime session wrapper (GPU/CPU)
      ModelRegistry.ts ← singleton; scans weights/, loads concurrently at startup
      crater/CraterDetectionModel.ts
      terrain/TerrainClassificationModel.ts
      landing/LandingZoneModel.ts
    utils/
      deviceManager.ts    ← GPU provider detection (CUDA/CoreML/DirectML/CPU)
      inferenceCache.ts   ← SHA-256-keyed LRU cache, per-model instances
      imagePreprocessor.ts ← sharp resize + NCHW float32 normalisation (imagenet or unit)
      tensorUtils.ts      ← readScalar, readMatrix, softmax, argmax, clamp
    services/           ← existing OpenRouter pipeline (unchanged interface)
```

### Startup flow
`index.ts` awaits `ModelRegistry.getInstance().initialize()` BEFORE `app.listen()`.
Registry scans `weights/`, loads any present `.onnx` files concurrently, logs status table.
Missing weights → `INFO "Weights not present — stage will use OpenRouter fallback"`.
Complete in <1ms when weights/ is empty; no impact on cold-start when no models present.

### Pipeline priority per stage
1. Local ONNX model (if weights file present) — zero cost, offline capable
2. OpenRouter vision API (existing behaviour) — requires OPENROUTER_API_KEY
3. Deterministic computation (roughness/hazard stages) — always instant

### Adding a new model (operator guide)
1. Drop `<id>.onnx` into `weights/`
2. Add entry to `weights/manifest.json` (id, file, inputName, inputShape, outputNames, normalisation)
3. If no constructor exists in MODEL_CONSTRUCTORS in ModelRegistry.ts — add one
4. Restart server; registry picks it up automatically

### GPU support
`GPU_PROVIDER=cuda|coreml|directml|cpu` env var overrides auto-detect.
Set `CUDA_VISIBLE_DEVICES` to hint CUDA availability on Linux.
ONNX Runtime native libs (`libonnxruntime_providers_cuda.so` etc.) downloaded by postinstall.
pnpm `onlyBuiltDependencies` in root `package.json` authorises the build script.

### Inference cache
`InferenceCache` class: SHA-256 of raw image buffer → LRU Map entry.
Per-model cache via `InferenceCache.forModel(id)`.
Configurable via `CACHE_MAX_SIZE` (default 128) and `CACHE_TTL_MINUTES` (default 30) env vars.

## 10-stage analysis pipeline

Files: `artifacts/api-server/src/services/`
- `visionClient.ts` — shared `callVision()` and `callText()` helpers, `clamp()` utils
- `preprocessor.ts` — stage 1: image quality, lunar validation
- `craterDetector.ts` — stage 2: crater count, sizes, high-density region
- `rockDetector.ts` — stage 3: rock/boulder density, clearest region
- `shadowDetector.ts` — stage 4: shadow fraction, direction, sun angle
- `terrainSegmentor.ts` — stage 5: terrain type classification (vision)
- `slopeEstimator.ts` — stage 6: slope in degrees via shadow geometry (vision)
- `roughnessEstimator.ts` — stage 7: roughness index (pure computation from 2–4, 6)
- `landingZoneGenerator.ts` — stage 8: 3 zones with image-space coordinates (vision)
- `hazardMapper.ts` — stage 9: composite hazard level (pure computation)
- `recommendationEngine.ts` — stage 10: safetyScore, confidence, zone string (text AI)
- `pipeline.ts` — orchestrator, 4-round parallel execution; checks ModelRegistry first

**Execution rounds (parallel within each round):**
1. Stages 1–4: preprocessor + craterDetector + rockDetector + shadowDetector
2. Stages 5–7: terrainSegmentor + slopeEstimator (vision, parallel) + roughnessEstimator (instant)
3. Stages 8–9: landingZoneGenerator (vision) + hazardMapper (instant, parallel)
4. Stage 10: recommendationEngine (text call)

## Shared state / navigation

- `artifacts/mobile/context/MissionContext.tsx` — MissionProvider wraps root layout
- Navigation flow: Upload tab → `/analysis` (fullScreenModal stack) → `/(tabs)/mission`
- `constants/colors.ts` both light/dark keys (identical LunaVision dark tokens); `userInterfaceStyle: "dark"` forces dark mode
- Tab icons: SF Symbols on iOS, Feather on Android/web
