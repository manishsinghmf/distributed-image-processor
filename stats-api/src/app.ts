import express, { type ErrorRequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { getMetrics } from "./controllers/stats.controller.js";
import statsRoutes from "./routes/stats.routes.js";
import openApiDocument from "./openapi.js";
import { createAuthMiddleware } from "@dip/auth";
import { env } from "./config/env.js";

const app = express();

app.get("/openapi.json", (_req, res) => {
  res.json(openApiDocument);
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.get("/health", (_req, res) => {
  res.status(200).json({ message: "Stats API is running" });
});

// Prometheus scrapes through the ClusterIP-only stats-api Service.
app.get("/metrics", getMetrics);

const requireAuth = createAuthMiddleware({
  publicKey: env.JWT_PUBLIC_KEY,
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
});
app.use(requireAuth, statsRoutes);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const statusCode =
    typeof error?.statusCode === "number" ? error.statusCode : 500;
  const message =
    statusCode === 503
      ? "Stats service is temporarily unavailable"
      : "Internal server error";

  console.error("Stats API request failed:", error);

  res.status(statusCode).json({ success: false, message });
};

app.use(errorHandler);

export default app;
