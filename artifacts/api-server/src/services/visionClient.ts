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

export const AI_MODELS = {
  VISION_MODEL: "google/gemma-4-26b-a4b-it:free",
  TEXT_MODEL: "meta-llama/llama-3-8b-instruct:free",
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
    model = AI_MODELS.VISION_MODEL,
    temperature = 0.1,
  } = opts;

  let attempt = 0;
  const maxAttempts = 1;
  let lastError = new Error("Unknown error");

  while (attempt < maxAttempts) {
    try {
      const res = await fetch(OPENROUTER_BASE, {
        method: "POST",
        headers: { ...HEADERS, Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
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
        signal: AbortSignal.timeout(10000), // 10s timeout to prevent UI hanging
      });

      if (!res.ok) {
        if (res.status === 429 && attempt < maxAttempts - 1) {
          const retryAfter = res.headers.get("Retry-After");
          const delayMs = retryAfter ? parseInt(retryAfter) * 1000 : Math.pow(2, attempt) * 2000;
          logger.warn(`OpenRouter rate limit hit in vision call. Retrying after ${delayMs}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          attempt++;
          continue;
        }
        const body = await res.text();
        throw new Error(`Vision API ${res.status}: ${body.slice(0, 300)}`);
      }

      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
      };
      const raw = data.choices[0]?.message?.content ?? "";
      logger.debug({ model, rawHead: raw.slice(0, 120) }, "vision response");

      return extractJSON(raw);
    } catch (err: any) {
      lastError = err;
      if (err.message && err.message.includes("Vision API 429")) {
         throw err;
      }
      attempt++;
    }
  }
  
  throw lastError;
}

// ── Text-only call ─────────────────────────────────────────────────────────────

export async function callText(
  userPrompt: string,
  apiKey: string,
  opts: { maxTokens?: number; model?: string; temperature?: number } = {},
): Promise<Record<string, unknown>> {
  const {
    maxTokens = 600,
    model = AI_MODELS.TEXT_MODEL,
    temperature = 0.2,
  } = opts;

  let attempt = 0;
  const maxAttempts = 3;
  let lastError = new Error("Unknown error");

  while (attempt < maxAttempts) {
    try {
      const res = await fetch(OPENROUTER_BASE, {
        method: "POST",
        headers: { ...HEADERS, Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: AbortSignal.timeout(15000), // 15s timeout
      });

      if (!res.ok) {
        if (res.status === 429 && attempt < maxAttempts - 1) {
          const retryAfter = res.headers.get("Retry-After");
          const delayMs = retryAfter ? parseInt(retryAfter) * 1000 : Math.pow(2, attempt) * 2000;
          logger.warn(`OpenRouter rate limit hit in text call. Retrying after ${delayMs}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          attempt++;
          continue;
        }
        const body = await res.text();
        throw new Error(`Text API ${res.status}: ${body.slice(0, 300)}`);
      }

      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
      };
      const raw = data.choices[0]?.message?.content ?? "";
      logger.debug({ model, rawHead: raw.slice(0, 120) }, "text response");

      return extractJSON(raw);
    } catch (err: any) {
      lastError = err;
      if (err.message && err.message.includes("Text API 429")) {
         throw err;
      }
      attempt++;
    }
  }

  throw lastError;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Safely extract valid JSON embedded in markdown fences or surrounding text. */
export function extractJSON(raw: string): Record<string, unknown> {
  const mdMatch = raw.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (mdMatch) {
    try {
      return JSON.parse(mdMatch[1]) as Record<string, unknown>;
    } catch (e) {
      // Fallback to searching the whole string
    }
  }

  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  
  if (start !== -1 && end !== -1 && end > start) {
    const candidate = raw.substring(start, end + 1);
    try {
      return JSON.parse(candidate) as Record<string, unknown>;
    } catch (e: any) {
      throw new Error(`Failed to parse extracted JSON object: ${e.message}`);
    }
  }
  
  throw new Error(`No JSON object found in response: ${raw.slice(0, 120)}`);
}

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
