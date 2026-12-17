import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createAccessToken } from "@dip/auth";
import { env } from "../src/config/env.js";

const mocks = vi.hoisted(() => ({
  getSystemStats: vi.fn(),
  formatPrometheusMetrics: vi.fn(),
}));

vi.mock("../src/services/stats.service.js", () => ({
  getSystemStats: mocks.getSystemStats,
}));
vi.mock("../src/metrics/prometheus.js", () => ({
  formatPrometheusMetrics: mocks.formatPrometheusMetrics,
}));

import app from "../src/app.js";

const stats = {
  totalJobs: 12,
  completedJobs: 7,
  failedJobs: 1,
  pendingJobs: 3,
  processingJobs: 1,
  averageProcessingTimeSeconds: 2.5,
  processingDurationCount: 7,
  processingDurationSumSeconds: 17.5,
  rabbitmqQueueDepth: 4,
  rabbitmqConsumers: 2,
};
const userToken = createAccessToken({ userId: "user-1", privateKey: process.env.JWT_PRIVATE_KEY!, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE });

describe("Stats API", () => {
  afterEach(() => vi.clearAllMocks());

  it("reports service health", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Stats API is running" });
  });

  it("returns job totals, processing time, and RabbitMQ depth at /stats", async () => {
    mocks.getSystemStats.mockResolvedValue(stats);

    const response = await request(app).get("/stats").set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: stats });
  });

  it("exposes Prometheus metrics at /metrics", async () => {
    mocks.getSystemStats.mockResolvedValue(stats);
    mocks.formatPrometheusMetrics.mockReturnValue(
      "# TYPE jobs_submitted_total counter\njobs_submitted_total 12\n",
    );

    const response = await request(app).get("/metrics").set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/plain/);
    expect(response.headers["content-type"]).toContain("version=0.0.4");
    expect(response.text).toContain("jobs_submitted_total 12");
    expect(mocks.formatPrometheusMetrics).toHaveBeenCalledWith(stats);
  });

  it("returns 503 when a stats dependency is unavailable", async () => {
    const error = Object.assign(new Error("database unavailable"), {
      statusCode: 503,
    });
    mocks.getSystemStats.mockRejectedValue(error);

    const response = await request(app).get("/stats").set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      success: false,
      message: "Stats service is temporarily unavailable",
    });
  });

  it("returns 503 from metrics when a stats dependency is unavailable", async () => {
    const error = Object.assign(new Error("broker unavailable"), {
      statusCode: 503,
    });
    mocks.getSystemStats.mockRejectedValue(error);

    const response = await request(app).get("/metrics").set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(503);
    expect(mocks.formatPrometheusMetrics).not.toHaveBeenCalled();
  });

  it("returns a generic 500 response for unexpected errors", async () => {
    mocks.getSystemStats.mockRejectedValue(new Error("unexpected failure"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await request(app).get("/stats").set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
  });

  it("requires authentication for statistics and metrics without checking a role", async () => {
    expect((await request(app).get("/stats")).status).toBe(401);
    mocks.getSystemStats.mockResolvedValue(stats);
    expect((await request(app).get("/metrics").set("Authorization", `Bearer ${userToken}`)).status).toBe(200);
    expect(mocks.getSystemStats).toHaveBeenCalledOnce();
  });
});
