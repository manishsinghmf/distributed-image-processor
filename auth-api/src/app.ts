import express, { type ErrorRequestHandler } from "express";
import authRoutes from "./routes/auth.routes.js";
import { env } from "./config/env.js";

const app = express();
const allowedOrigins = env.CORS_ORIGINS.split(",").map((origin) =>
  origin.trim(),
);
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (allowedOrigins.includes("*")) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
    res.sendStatus(204);
    return;
  }
  next();
});
app.use(express.json({ limit: "16kb" }));
app.get("/health", (_req, res) =>
  res.status(200).json({ message: "Auth API is running" }),
);
app.use("/auth", authRoutes);
const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error("Auth API request failed:", error);
  const statusCode = error?.status === 400 ? 400 : 500;
  res.status(statusCode).json({
    success: false,
    message:
      statusCode === 400
        ? "Invalid JSON request body"
        : "Internal server error",
  });
};
app.use(errorHandler);

export default app;
