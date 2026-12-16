import { Router } from "express";
import { getMetrics, getStats } from "../controllers/stats.controller.js";

const router = Router();

router.get("/stats", getStats);
router.get("/metrics", getMetrics);

export default router;
