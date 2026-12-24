import express, { type Request, type Response } from "express";
import compression from "compression";
import path from "path";
import { initDB } from "./localDataStore.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { errorHandler } from "./middleware/errorHandler.js";

import healthRouter from "./routes/health.js";
import tokensRouter from "./routes/tokens.js";
import snifferRouter from "./routes/sniffer.js";
import marketRouter from "./routes/market.js";
import localDbRouter from "./routes/localDb.js";
import dofusbookRouter from "./routes/dofusbook.js";

const app = express();

// Initialize Database Schemas and Background Sync
initDB()
  .then(() => {
    console.log("[Database] Turso schemas initialized.");
  })
  .catch((e) =>
    console.error("[Database Error] Failed to initialize Turso:", e),
  );

// Core Middlewares
app.use(compression() as unknown as express.RequestHandler);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(requestLogger);

// Local extracted item icons (1x WebP); terminate with 404 to prevent SPA index.html fallback
const localIconsDir = path.join(process.cwd(), "local_assets", "icons");
app.use("/assets/icons", express.static(localIconsDir, { maxAge: "365d", immutable: true }));
app.use("/assets/icons", (_req, res) => {
  res.status(404).end();
});

// API Route Handlers
app.use("/api", healthRouter);
app.use("/api", tokensRouter);
app.use("/api", snifferRouter);
app.use("/api", marketRouter);
app.use("/api", localDbRouter);
app.use("/api", dofusbookRouter);

// Centralized Error Handler
app.use(errorHandler);

export { app };

export default function handler(req: Request, res: Response) {
  if (req.url && !req.url.startsWith("/api")) {
    req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
  }
  return app(req, res);
}
