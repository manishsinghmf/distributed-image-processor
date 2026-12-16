import type { NextFunction, Request, Response } from "express";
import { formatPrometheusMetrics } from "../metrics/prometheus.js";
import { getSystemStats } from "../services/stats.service.js";

const PROMETHEUS_CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";

export async function getStats(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stats = await getSystemStats();
    res.status(200).json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
}

export async function getMetrics(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stats = await getSystemStats();
    res.status(200);
    res.setHeader("Content-Type", PROMETHEUS_CONTENT_TYPE);
    res.send(formatPrometheusMetrics(stats));
  } catch (error) {
    next(error);
  }
}
