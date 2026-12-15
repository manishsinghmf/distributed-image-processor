import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import imageRoutes from "./routes/image.routes.js";
import jobRoutes from "./routes/job.routes.js";

const app = express();

app.use(cors());
app.use(helmet());
app.use(morgan("dev"));

app.get("/health", (req, res) => {
  res.status(200).json({
    message: "Image API is running",
  });
});

app.use("/api/images", imageRoutes);
app.use("/jobs", jobRoutes);

export default app;
