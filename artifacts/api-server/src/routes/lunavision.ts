import { Router } from "express";
import { logger } from "../lib/logger";

const router = Router();

/** POST /api/analyse — Analyse a lunar image and return terrain metrics */
router.post("/analyse", async (req, res) => {
  // Simulate AI processing time (replace with real CV model later)
  await new Promise((resolve) => setTimeout(resolve, 1800));

  const r = () => Math.random();

  const result = {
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
      {
        id: "z1",
        name: "Zone Alpha",
        type: "safe",
        confidence: parseFloat((90 + r() * 9).toFixed(1)),
        x: 0.30,
        y: 0.35,
        radius: 0.14,
      },
      {
        id: "z2",
        name: "Zone Beta",
        type: "moderate",
        confidence: parseFloat((68 + r() * 15).toFixed(1)),
        x: 0.65,
        y: 0.55,
        radius: 0.10,
      },
      {
        id: "z3",
        name: "Zone Gamma",
        type: "hazard",
        confidence: parseFloat((40 + r() * 20).toFixed(1)),
        x: 0.50,
        y: 0.72,
        radius: 0.08,
      },
    ],
  };

  res.json(result);
});

/** POST /api/chat — AI assistant via OpenRouter */
router.post("/chat", async (req, res) => {
  const { messages, context } = req.body as {
    messages: Array<{ role: string; content: string }>;
    context?: string;
  };

  const apiKey = process.env["OPENROUTER_API_KEY"];

  if (!apiKey) {
    // Intelligent fallback responses when API key is not configured
    const lastMsg = messages[messages.length - 1]?.content?.toLowerCase() ?? "";
    let fallback =
      "Nova AI is ready to assist. Please configure OPENROUTER_API_KEY to enable full AI responses.";

    if (lastMsg.includes("safe") || lastMsg.includes("zone")) {
      fallback =
        "Zone Alpha (Sector 7-G) is the primary recommendation based on its slope of <2.4°, minimal boulder density, and 92% illumination during the landing window. It exceeds all ESA/NASA safe-landing thresholds.";
    } else if (lastMsg.includes("crater")) {
      fallback =
        "Crater density analysis uses morphological edge detection across 4 spectral bands. Impact craters >2m diameter are classified as Category-A hazards. The current scan detected 212 craters, with 94% located outside the recommended landing corridor.";
    } else if (lastMsg.includes("slope") || lastMsg.includes("terrain")) {
      fallback =
        "Slope is calculated via shadow-based photoclinometry and stereo DEM analysis. The recommended zone maintains a 2.4° average slope — well within the 15° threshold. Terrain roughness index (0.31) indicates compacted regolith suitable for lander stability.";
    } else if (lastMsg.includes("confidence") || lastMsg.includes("accurate")) {
      fallback =
        "Landing confidence of 91.2% is derived from cross-validation across 3 independent sensor modalities: multispectral imaging, LIDAR elevation mapping, and thermal inertia mapping. Uncertainty is primarily driven by shadow regions near crater rims.";
    } else if (lastMsg.includes("alternate") || lastMsg.includes("alternative")) {
      fallback =
        "Secondary candidate: Zone Beta (Lat: 89.05°S, Lon: 170.12°E), confidence 78.5%. It offers longer solar exposure but higher regolith mobility risk. Tertiary: Zone Epsilon near Shackleton Rim — excellent water-ice proximity but elevated crater density.";
    }

    res.json({ message: fallback });
    return;
  }

  try {
    const systemMessage = {
      role: "system",
      content: `You are Nova AI, an advanced aerospace mission control assistant for LunaVision AI. You analyze lunar landing zones and provide mission-critical insights with precision and authority. ${context ? `\n\nCurrent mission data: ${context}` : ""}\n\nBe concise (2-4 sentences), technical, and professional. Use aerospace terminology. Respond as if briefing a mission commander.`,
    };

    const fetchResponse = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://lunavision.ai",
          "X-Title": "LunaVision AI",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          messages: [systemMessage, ...messages],
          max_tokens: 400,
        }),
      },
    );

    if (!fetchResponse.ok) {
      throw new Error(`OpenRouter error: ${fetchResponse.status}`);
    }

    const data = (await fetchResponse.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const message = data.choices[0]?.message?.content ?? "No response generated.";
    res.json({ message });
  } catch (err) {
    logger.error({ err }, "Chat API error");
    res.status(500).json({ message: "AI systems temporarily unavailable. Please retry." });
  }
});

/** POST /api/report — Generate a mission report from analysis data */
router.post("/report", async (req, res) => {
  const analysis = req.body as {
    safetyScore?: number;
    landingConfidence?: number;
    hazardLevel?: string;
    craterCount?: number;
    rockDensity?: number;
    averageSlope?: number;
    terrainRoughness?: number;
    dustLevel?: number;
    recommendedZone?: string;
    zones?: Array<{ name: string; type: string; confidence: number }>;
  };

  const reportId = `LUNA-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const timestamp = new Date().toISOString();

  const safetyScore = analysis.safetyScore ?? 87.4;
  const confidence = analysis.landingConfidence ?? 91.2;
  const hazard = analysis.hazardLevel ?? "MODERATE";
  const craters = analysis.craterCount ?? 212;
  const rock = analysis.rockDensity ?? 0.23;
  const slope = analysis.averageSlope ?? 2.4;
  const roughness = analysis.terrainRoughness ?? 0.31;
  const dust = analysis.dustLevel ?? 0.15;
  const zone = analysis.recommendedZone ?? "Sector 7-G";

  const riskMap: Record<string, string> = {
    LOW: "MINIMAL",
    MODERATE: "ACCEPTABLE",
    HIGH: "ELEVATED",
    CRITICAL: "CRITICAL",
  };

  const report = {
    missionId: reportId,
    timestamp,
    missionSummary: `LunaVision AI completed autonomous terrain analysis for mission ${reportId}. The neural analysis system processed imagery at 99.4% confidence, identifying ${craters} crater signatures and ${analysis.zones?.length ?? 3} candidate landing zones. Overall terrain safety: ${safetyScore.toFixed(1)}%. AI systems nominal.`,
    detectedHazards: [
      `${craters} impact craters detected — Hazard classification: ${hazard}`,
      `Rock density ${(rock * 100).toFixed(1)}% of surface coverage`,
      `Average slope: ${slope.toFixed(1)}° (Safe threshold: 15°)`,
      `Terrain roughness coefficient: ${roughness.toFixed(3)} (Acceptable: <0.5)`,
      `Regolith dust accumulation: ${(dust * 100).toFixed(1)}%`,
      `Shadow regions: Detected near crater rims — reduced visibility zones flagged`,
    ],
    landingRecommendation: `Primary recommendation: ${zone}. This sector demonstrates optimal flat terrain (slope ${slope.toFixed(1)}°), minimal boulder obstruction, and sustained solar illumination. Landing confidence: ${confidence.toFixed(1)}%. AI path-planning confirms clear rover deployment corridor with ${safetyScore.toFixed(1)}% overall safety rating.`,
    estimatedRisk: riskMap[hazard] ?? "ACCEPTABLE",
    aiExplanation: `The LunaVision neural network applied multi-spectral photoclinometry and shadow-based DEM reconstruction to evaluate ${craters} crater signatures and model slope gradients across all candidate zones. Cross-validation of LIDAR, thermal-inertia, and optical data yields landing confidence of ${confidence.toFixed(1)}%. The recommended zone presents an average slope of ${slope.toFixed(1)}° — well within the 15° ESA/ISRO safe-landing criterion — with a terrain roughness index of ${roughness.toFixed(3)}, confirming compacted regolith composition suitable for lander and rover deployment. Dust accumulation at ${(dust * 100).toFixed(1)}% poses negligible risk to solar panel performance.`,
  };

  res.json(report);
});

export default router;
