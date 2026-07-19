/**
 * Shared HTTP client for OpenRouter vision + text completions.
 * Every pipeline service imports from here — no raw fetch() elsewhere.
 */

import { logger } from "../lib/logger";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1/chat/completions";
const HEADERS = {
  "Content-Type": "application/json",
  "HTTP-Referer": "https://lunavision.ai",
  "X-Title": "LunaVision AI",
};

// ── Vision call ────────────────────────────────────────────────────────────────

export async function callVision(
  imageBase64: string,
  prompt: string,
  apiKey: string,
  opts: { maxTokens?: number; model?: string; temperature?: number } = {},
): Promise<Record<string, unknown>> {
  const {
    maxTokens = 500,
    model = "google/gemini-2.0-flash",
    temperature = 0.1,
  } = opts;

  const res = await fetch(OPENROUTER_BASE, {
    method: "POST",
    headers: { ...HEADERS, Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: `data:image/jpeg;base64,${imageBase64}`, detail: "high" },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vision API ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices: Array<{ message: { content: string } }>;
  };
  const raw = data.choices[0]?.message?.content ?? "";
  logger.debug({ model, rawHead: raw.slice(0, 120) }, "vision response");

  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`No JSON in vision response (${raw.slice(0, 120)})`);
  return JSON.parse(match[0]) as Record<string, unknown>;
}

// ── Text-only call ─────────────────────────────────────────────────────────────

export async function callText(
  userPrompt: string,
  apiKey: string,
  opts: { maxTokens?: number; model?: string; temperature?: number } = {},
): Promise<Record<string, unknown>> {
  const {
    maxTokens = 600,
    model = "openai/gpt-4o-mini",
    temperature = 0.2,
  } = opts;

  const res = await fetch(OPENROUTER_BASE, {
    method: "POST",
    headers: { ...HEADERS, Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Text API ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices: Array<{ message: { content: string } }>;
  };
  const raw = data.choices[0]?.message?.content ?? "";
  logger.debug({ model, rawHead: raw.slice(0, 120) }, "text response");

  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`No JSON in text response (${raw.slice(0, 120)})`);
  return JSON.parse(match[0]) as Record<string, unknown>;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Clamp a number to [min, max], using fallback if value is not finite. */
export function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  return isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Coerce to integer, clamped. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return Math.floor(clamp(value, min, max, fallback));
}

/** Parse nested object from raw data safely. */
export function nested(obj: unknown, key: string): Record<string, unknown> {
  const v = (obj as Record<string, unknown>)?.[key];
  return (typeof v === "object" && v !== null && !Array.isArray(v))
    ? (v as Record<string, unknown>)
    : {};
}
