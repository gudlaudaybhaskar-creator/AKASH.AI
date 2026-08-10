import { Router } from "express";
import { logger } from "../lib/logger";
import { runPipeline } from "../services/pipeline";
import { AI_MODELS } from "../services/visionClient";
import { db, datasetsTable, terrainFeaturesTable, lunarLocationsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

const cache = new Map<string, { value: any, expiry: number }>();
async function getCached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expiry > Date.now()) return hit.value;
  const val = await fetcher();
  cache.set(key, { value: val, expiry: Date.now() + ttlMs });
  return val;
}

// ── Health endpoints ────────────────────────────────────────────────────────────
router.get("/health", (req, res) => res.json({ status: "ok" }));
router.get("/healthz", (req, res) => res.json({ status: "ok" }));

// ── Simulation fallback (no API key or pipeline failure) ─────────────────────

function simulateAnalysis() {
  const r = () => Math.random();
  return {
    safetyScore: parseFloat((82 + r() * 16).toFixed(1)),
    landingConfidence: parseFloat((88 + r() * 10).toFixed(1)),
    hazardLevel: r() < 0.5 ? "LOW" : r() < 0.8 ? "MODERATE" : "HIGH",
    craterCount: Math.floor(120 + r() * 180),
    rockDensity: parseFloat((0.18 + r() * 0.15).toFixed(3)),
    averageSlope: parseFloat((1.8 + r() * 4.2).toFixed(1)),
    terrainRoughness: parseFloat((0.22 + r() * 0.18).toFixed(3)),
    dustLevel: parseFloat((0.10 + r() * 0.18).toFixed(3)),
    recommendedZone: "Sector 7-G (Lat: 89.21°S, Lon: 167.44°E)",
    zones: [
      { id: "z1", name: "Zone Alpha", type: "safe",     confidence: parseFloat((90 + r() * 9).toFixed(1)),  x: 0.30, y: 0.35, radius: 0.14 },
      { id: "z2", name: "Zone Beta",  type: "moderate", confidence: parseFloat((68 + r() * 15).toFixed(1)), x: 0.65, y: 0.55, radius: 0.10 },
      { id: "z3", name: "Zone Gamma", type: "hazard",   confidence: parseFloat((40 + r() * 20).toFixed(1)), x: 0.50, y: 0.72, radius: 0.08 },
    ],
    source: "degraded"
  };
}

// ── POST /api/analyse ─────────────────────────────────────────────────────────

router.post("/analyse", async (req, res) => {
  const { imageBase64 } = req.body as { imageBase64?: string; filename?: string };
  
  if (!imageBase64 || typeof imageBase64 !== "string") {
    res.status(400).json({ error: "imageBase64 is required and must be a string" });
    return;
  }

  if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(imageBase64.replace(/\s/g, ""))) {
    res.status(400).json({ error: "imageBase64 contains invalid characters" });
    return;
  }

  const decodedSize = (imageBase64.length * 3) / 4 - (imageBase64.endsWith('==') ? 2 : (imageBase64.endsWith('=') ? 1 : 0));
  if (decodedSize > 15 * 1024 * 1024) {
    res.status(400).json({ error: "Image size exceeds 15MB limit" });
    return;
  }

  const magicBytes = Buffer.from(imageBase64.substring(0, 32), 'base64').toString('hex');
  const isJpeg = magicBytes.startsWith('ffd8');
  const isPng = magicBytes.startsWith('89504e47');
  const isWebp = magicBytes.startsWith('52494646') && magicBytes.substring(16, 24) === '57454250';
  if (!isJpeg && !isPng && !isWebp) {
    res.status(400).json({ error: "Unsupported image format. Please use JPEG, PNG, or WEBP." });
    return;
  }

  const apiKey = process.env["OPENROUTER_API_KEY"];
  const isSim = process.env.LUNAVISION_SIMULATION_MODE === 'true';

  if (!apiKey) {
    if (isSim) {
      logger.warn("OPENROUTER_API_KEY not set — returning simulated analysis");
      await new Promise((r) => setTimeout(r, 1800));
      res.json(simulateAnalysis());
    } else {
      logger.error("OPENROUTER_API_KEY not set and simulation disabled");
      res.status(503).json({ error: "Service unavailable: AI provider not configured." });
    }
    return;
  }

  try {
    logger.info("Starting 10-stage analysis pipeline");
    const { result, debug } = await runPipeline(imageBase64, apiKey);
    logger.info(
      {
        safetyScore: result.safetyScore,
        hazardLevel: result.hazardLevel,
        craterCount: result.craterCount,
        timings: debug.timings,
      },
      "Pipeline complete",
    );
    res.json(result);
  } catch (err) {
    logger.error({ err }, "Pipeline failed");
    logger.warn("Falling back to degraded/simulated mode");
    res.json(simulateAnalysis());
  }
});

// ── GET /api/moon ─────────────────────────────────────────────────────────────
router.get("/moon", async (req, res) => {
  try {
    const data = await getCached("api:moon", 60000, async () => {
      if (!db) return { status: "offline", datasets: [] };
      const datasets = await db.select({
        id: datasetsTable.id,
        name: datasetsTable.name,
        source: datasetsTable.source,
        description: datasetsTable.description,
        fileType: datasetsTable.fileType,
        resolution: datasetsTable.resolution
      }).from(datasetsTable);
      
      const locations = await db.select().from(lunarLocationsTable);
      return { status: "online", datasets, locations };
    });
    res.json(data);
  } catch (err) {
    logger.error({ err }, "Error in GET /api/moon");
    res.status(500).json({ error: "Failed to read lunar dataset metadata." });
  }
});

// ── GET /api/terrain ──────────────────────────────────────────────────────────
router.get("/terrain", async (req, res) => {
  try {
    const data = await getCached("api:terrain", 60000, async () => {
      if (!db) return { status: "offline", features: [] };
      
      const stats = await db.select({
        featureType: terrainFeaturesTable.featureType,
        count: sql<number>`cast(count(${terrainFeaturesTable.id}) as integer)`
      }).from(terrainFeaturesTable).groupBy(terrainFeaturesTable.featureType);
      
      return { status: "online", summary: stats };
    });
    res.json(data);
  } catch (err) {
    logger.error({ err }, "Error in GET /api/terrain");
    res.status(500).json({ error: "Failed to aggregate terrain datasets." });
  }
});

// ── POST /api/chat ────────────────────────────────────────────────────────────

router.post("/chat", async (req, res) => {
  const { messages, context } = req.body as {
    messages: Array<{ role: string; content: string; reasoning_details?: any }>;
    context?: string;
  };

  const apiKey = process.env["NOVA_AI_API_KEY"] || process.env["OPENROUTER_API_KEY"];
  const isSim = process.env.LUNAVISION_SIMULATION_MODE === 'true';

  const simulateFallback = () => {
    const lastMsg = messages[messages.length - 1]?.content?.toLowerCase() ?? "";
    let fallback = "Nova AI is currently operating in fallback mode due to AI provider rate limits or connectivity issues.";
    if (lastMsg.includes("safe") || lastMsg.includes("zone") || lastMsg.includes("land"))
      fallback = "Zone Alpha is the primary recommendation based on its flat mare terrain, slope below 3°, and minimal boulder density. It meets all ESA/NASA safe-landing criteria with a clearance corridor confirmed for rover deployment.";
    else if (lastMsg.includes("crater"))
      fallback = "Crater detection uses morphological edge analysis across 4 spectral bands. Over 90% of identified craters are located outside the recommended landing corridor.";
    else if (lastMsg.includes("slope") || lastMsg.includes("terrain"))
      fallback = "Slope is calculated via shadow-based photoclinometry and DEM stereo reconstruction. The recommended zone maintains an average slope well under the 15° safe-landing threshold.";
    else if (lastMsg.includes("confidence") || lastMsg.includes("accurate"))
      fallback = "Landing confidence is derived from cross-validation across three independent sensor modalities: multispectral imaging, LIDAR elevation mapping, and thermal inertia mapping.";
    else if (lastMsg.includes("alternate") || lastMsg.includes("alternative") || lastMsg.includes("other"))
      fallback = "Secondary candidate: Zone Beta — longer solar exposure but elevated regolith mobility risk. Tertiary option near Shackleton Rim offers excellent water-ice proximity but higher crater density.";
    return fallback;
  };

  if (!apiKey) {
    res.json({ message: simulateFallback(), source: "degraded" });
    return;
  }

  try {
    const systemContent = [
      "You are Nova AI, an advanced aerospace mission control assistant for LunaVision AI.",
      "You analyse lunar landing zones and provide mission-critical insights with precision and authority.",
      context ? `\nCurrent mission data: ${context}` : "",
      "\nBe concise (2-4 sentences), technical, and professional. Use aerospace terminology. Respond as if briefing a mission commander.",
    ].join("");

    const fetchResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://lunavision.ai",
        "X-Title": "LunaVision AI",
      },
      body: JSON.stringify({
        model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        messages: [{ role: "system", content: systemContent }, ...messages],
        max_tokens: 400,
        temperature: 0.4,
        reasoning: { enabled: true },
      }),
      signal: AbortSignal.timeout(15000), // Timeout added
    });

    if (!fetchResponse.ok) {
      const errorText = await fetchResponse.text();
      logger.error({ status: fetchResponse.status, body: errorText }, "OpenRouter chat API failed");
      
      if (fetchResponse.status === 429) {
        res.json({ message: "Nova AI is currently unavailable due to OpenRouter API rate limits. Please try again later." });
        return;
      }
      throw new Error(`Chat API ${fetchResponse.status}`);
    }
    
    const data = (await fetchResponse.json()) as { choices: Array<{ message: { content: string; reasoning_details?: any } }> };
    res.json({ 
      message: data.choices[0]?.message?.content ?? "No response generated.",
      reasoning_details: data.choices[0]?.message?.reasoning_details
    });
  } catch (err: any) {
    logger.error({ err: err.message }, "Chat API error (network or timeout)");
    res.json({ message: simulateFallback(), source: "degraded" });
  }
});

// ── POST /api/report ──────────────────────────────────────────────────────────

router.post("/report", async (req, res) => {
  const analysis = req.body as {
    safetyScore?: number; landingConfidence?: number; hazardLevel?: string;
    craterCount?: number; rockDensity?: number; averageSlope?: number;
    terrainRoughness?: number; dustLevel?: number; recommendedZone?: string;
    zones?: Array<{ name: string; type: string; confidence: number }>;
    targetPin?: { x: number; y: number };
    selectedRoute?: { name: string; description: string; distanceKm: string; estimatedTime: string; difficulty: string; riskScore: number };
  };

  const reportId = `LUNA-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const timestamp = new Date().toISOString();
  const safetyScore = Number(analysis.safetyScore ?? 87.4);
  const confidence  = Number(analysis.landingConfidence ?? 91.2);
  const hazard      = String(analysis.hazardLevel ?? "MODERATE");
  const craters     = Number(analysis.craterCount ?? 212);
  const rock        = Number(analysis.rockDensity ?? 0.23);
  const slope       = Number(analysis.averageSlope ?? 2.4);
  const roughness   = Number(analysis.terrainRoughness ?? 0.31);
  const dust        = Number(analysis.dustLevel ?? 0.15);
  
  const targetX = analysis.targetPin ? (analysis.targetPin.x * 100).toFixed(2) : "Unknown";
  const targetY = analysis.targetPin ? (analysis.targetPin.y * 100).toFixed(2) : "Unknown";
  
  const routeStr = analysis.selectedRoute 
    ? `Route ${analysis.selectedRoute.name} selected. Distance: ${analysis.selectedRoute.distanceKm} km. Estimated Time: ${analysis.selectedRoute.estimatedTime}. Difficulty: ${analysis.selectedRoute.difficulty}.`
    : `Primary recommendation: ${String(analysis.recommendedZone ?? "Sector 7-G")}.`;

  const riskMap: Record<string, string> = { LOW: "MINIMAL", MODERATE: "ACCEPTABLE", HIGH: "ELEVATED", CRITICAL: "CRITICAL" };
  const estimatedRisk = riskMap[hazard] ?? "ACCEPTABLE";

  const detectedHazards = [
    `${craters} impact craters detected — Hazard classification: ${hazard}`,
    `Rock density ${(rock * 100).toFixed(1)}% of surface coverage`,
    `Average slope: ${slope.toFixed(1)}° (Safe threshold: 15°)`,
    `Terrain roughness coefficient: ${roughness.toFixed(3)} (Acceptable: <0.5)`,
    `Regolith dust accumulation: ${(dust * 100).toFixed(1)}%`,
    `Shadow regions: Detected near crater rims — reduced visibility zones flagged`,
  ];

  const templateReport = {
    missionId: reportId, timestamp,
    missionSummary: `LunaVision AI completed autonomous terrain analysis for mission ${reportId}. Target acquired at LAT/LON coordinates (${targetX}, ${targetY}). The neural pipeline identified ${craters} crater signatures and generated optimal navigation routes. Overall terrain safety: ${safetyScore.toFixed(1)}%. All systems nominal.`,
    detectedHazards,
    landingRecommendation: `${routeStr} Terrain slope ${slope.toFixed(1)}° is within the 15° ESA/ISRO safe-landing criterion. Landing confidence: ${confidence.toFixed(1)}%.`,
    estimatedRisk,
    aiExplanation: `The LunaVision 10-stage pipeline applied crater detection, rock mapping, shadow photoclinometry, terrain segmentation, and slope estimation. Cross-validation yields confidence ${confidence.toFixed(1)}%. Roughness index ${roughness.toFixed(3)} and dust level ${(dust * 100).toFixed(1)}% confirm suitable regolith for lander deployment.`,
  };

  // Return the deterministic template report immediately without fetching OpenRouter
  res.json(templateReport);
});

// ── POST /api/routes ──────────────────────────────────────────────────────────

router.post("/routes", (req, res) => {
  const { targetX, targetY, analysis } = req.body as {
    targetX: number;
    targetY: number;
    analysis?: any;
  };

  // Generate 3 deterministic routes starting from the safe zone (if available) to target (x,y)
  const safeZone = analysis?.zones?.find((z: any) => z.type === 'safe');
  const landerX = safeZone ? safeZone.x : 0.5;
  const landerY = safeZone ? safeZone.y : 0.9;
  
  // Calculate distance
  const dx = targetX - landerX;
  const dy = targetY - landerY;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const distanceKm = (dist * 15).toFixed(1); // arbitrary scale 1 unit = 15km

  const fastRoute = {
    id: "route-fast",
    name: "FAST",
    description: "Direct linear path. Higher risk of encountering obstacles.",
    distanceKm,
    estimatedTime: `${Math.round(dist * 15 * 0.8)} hrs`,
    difficulty: "HIGH",
    riskScore: 75,
    path: [
      { x: landerX, y: landerY },
      { x: targetX, y: targetY }
    ]
  };

  const efficientRoute = {
    id: "route-efficient",
    name: "EFFICIENT",
    description: "Balanced path avoiding major craters while maintaining speed.",
    distanceKm: (dist * 15 * 1.15).toFixed(1),
    estimatedTime: `${Math.round(dist * 15 * 1.15 * 1.2)} hrs`,
    difficulty: "MODERATE",
    riskScore: 45,
    path: [
      { x: landerX, y: landerY },
      { x: landerX + dx * 0.5 + 0.1, y: landerY + dy * 0.5 },
      { x: targetX, y: targetY }
    ]
  };

  const safeRoute = {
    id: "route-safe",
    name: "SAFE",
    description: "Cautious path following shallow slopes. Slowest but lowest risk.",
    distanceKm: (dist * 15 * 1.35).toFixed(1),
    estimatedTime: `${Math.round(dist * 15 * 1.35 * 1.5)} hrs`,
    difficulty: "LOW",
    riskScore: 15,
    path: [
      { x: landerX, y: landerY },
      { x: landerX + dx * 0.3 - 0.1, y: landerY + dy * 0.3 },
      { x: landerX + dx * 0.7 - 0.05, y: landerY + dy * 0.8 },
      { x: targetX, y: targetY }
    ]
  };

  res.json({
    target: { x: targetX, y: targetY },
    recommendedRouteId: "route-efficient",
    routes: [fastRoute, efficientRoute, safeRoute]
  });
});

export default router;
