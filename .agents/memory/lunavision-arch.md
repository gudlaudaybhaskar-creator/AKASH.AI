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
- `pipeline.ts` — orchestrator, 4-round parallel execution

**Execution rounds (parallel within each round):**
1. Stages 1–4: preprocessor + craterDetector + rockDetector + shadowDetector (4 concurrent vision calls)
2. Stages 5–7: terrainSegmentor + slopeEstimator (vision, parallel) + roughnessEstimator (instant computation)
3. Stages 8–9: landingZoneGenerator (vision) + hazardMapper (instant computation, parallel)
4. Stage 10: recommendationEngine (text call)

**Why:** Parallelism keeps total latency ~10-15s instead of ~30s+ sequential. Each service owns its interface, prompt, and validation/clamping — the pipeline only orchestrates timing.

## Shared state / navigation

- `artifacts/mobile/context/MissionContext.tsx` — MissionProvider wraps root layout
- Navigation flow: Upload tab → `/analysis` (fullScreenModal stack) → `/(tabs)/mission`
- `constants/colors.ts` both light/dark keys (identical LunaVision dark tokens); `userInterfaceStyle: "dark"` forces dark mode
- Tab icons: SF Symbols on iOS, Feather on Android/web
