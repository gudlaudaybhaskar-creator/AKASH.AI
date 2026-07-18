---
name: LunaVision AI architecture
description: Mobile app + API server architecture decisions for the LunaVision AI lunar landing analysis app.
---

## Key decisions

- Expo mobile artifact at `artifacts/mobile`, API server at `artifacts/api-server`
- Backend routes `/api/analyse`, `/api/chat`, `/api/report` in `artifacts/api-server/src/routes/lunavision.ts`
- Image sent as base64 JSON (not multipart) — avoids multer, compatible with OpenAPI codegen
- `OPENROUTER_API_KEY` is server-side only; client never sees it
- Analysis results are simulated with realistic randomization when no CV model is wired up
- Shared state lives in `artifacts/mobile/context/MissionContext.tsx` (MissionProvider wraps root layout)
- Navigation flow: Upload tab → `/analysis` (fullScreenModal stack) → `/(tabs)/mission`
- `constants/colors.ts` has both light and dark keys (identical LunaVision dark tokens); `userInterfaceStyle: "dark"` in `app.json` forces dark mode
- LunaVision-specific color tokens added to colors.ts: `surface`, `surfaceContainer`, `surfaceContainerHigh`, `tertiary`, `safe`, `moderate`, `hazard`, `glassBackground`, `glassBorder`
- Tab icons: SF Symbols on iOS (via SymbolView + NativeTabs), Feather on Android/web
- Chat fallback responses hardcoded in backend when `OPENROUTER_API_KEY` is absent — app stays demo-able without a key

**Why:** OpenRouter key must stay server-side to avoid client exposure. Base64 image approach was chosen over multipart for simplicity with the existing express.json() middleware.
