import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// Body parsers — MUST be registered before routes so req.body is populated
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));

// Enable simulation mode by default if env var is not explicitly set
if (!process.env["LUNAVISION_SIMULATION_MODE"]) {
  process.env["LUNAVISION_SIMULATION_MODE"] = "true";
}

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
const corsOptions = {
  origin: process.env.NODE_ENV === "production" && process.env.EXPO_PUBLIC_DOMAIN
    ? [`https://${process.env.EXPO_PUBLIC_DOMAIN}`, `http://${process.env.EXPO_PUBLIC_DOMAIN}`]
    : "*",
};
app.use(cors(corsOptions));
// Serve static dataset and assets
const candidateDatasetDirs = [
  path.resolve(process.cwd(), "../../../"),
  path.resolve(process.cwd(), "../../"),
  path.resolve(process.cwd(), "../"),
  process.cwd(),
];
for (const dir of candidateDatasetDirs) {
  app.use("/dataset", express.static(dir));
}

const candidateAssetDirs = [
  path.resolve(process.cwd(), "../mobile/assets"),
  path.resolve(process.cwd(), "artifacts/mobile/assets"),
  path.resolve(process.cwd(), "assets"),
];
for (const dir of candidateAssetDirs) {
  app.use("/assets", express.static(dir));
}

app.use("/api", router);

export default app;
