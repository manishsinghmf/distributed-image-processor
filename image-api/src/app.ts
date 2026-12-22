import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import imageRoutes from "./routes/image.routes.js";
import jobRoutes from "./routes/job.routes.js";
import { createAuthMiddleware } from "@dip/auth";
import { env } from "./config/env.js";

const app = express();

app.use(cors());
app.use(helmet());
app.use(morgan("dev"));

app.get("/health", (req, res) => {
  res.status(200).json({
    message: "Image API is running",
  });
});

const requireAuth = createAuthMiddleware({
  publicKey: env.JWT_PUBLIC_KEY,
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
});
app.use("/api/images", requireAuth, imageRoutes);
app.use("/jobs", requireAuth, jobRoutes);

export default app;
