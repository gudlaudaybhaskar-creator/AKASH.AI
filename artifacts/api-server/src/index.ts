import app from "./app";
import { logger } from "./lib/logger";
import { ModelRegistry } from "./models/ModelRegistry";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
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
