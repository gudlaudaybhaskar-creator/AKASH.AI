import app from "./app";
import { logger } from "./lib/logger";
import { ModelRegistry } from "./models/ModelRegistry";

const rawPort = process.env["PORT"] || "5000";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  logger.info({
    env: {
      OPENROUTER_API_KEY: !!process.env["OPENROUTER_API_KEY"],
      DATABASE_URL: !!process.env["DATABASE_URL"],
      SUPABASE_URL: !!process.env["SUPABASE_URL"],
      LUNAVISION_SIMULATION_MODE: process.env["LUNAVISION_SIMULATION_MODE"] === 'true'
    }
  }, "Environment Configuration Loaded");

  // ── Initialise model registry before accepting requests ──────────────────
  // If weights/ is empty every stage gracefully falls back to OpenRouter.
  // This await completes in milliseconds when no weights are present.
  try {
    await ModelRegistry.getInstance().initialize();
    const readyCount = ModelRegistry.getInstance().readyCount;
    if (readyCount > 0) {
      logger.info({ readyCount }, "Local models ready — pipeline will use on-device inference");
    } else {
      logger.info("No local models found — pipeline will use OpenRouter for all stages");
    }
  } catch (err) {
    // Non-fatal: if registry init throws, log and continue — OpenRouter fallback handles everything
    logger.error({ err }, "ModelRegistry initialisation error — continuing with OpenRouter fallback");
  }

  // ── Start HTTP server ─────────────────────────────────────────────────────
  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Fatal startup error");
  process.exit(1);
});
