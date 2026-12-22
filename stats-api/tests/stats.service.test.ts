import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  getRabbitChannel: vi.fn(),
}));

vi.mock("../src/db/pool.js", () => ({ default: { query: mocks.query } }));
vi.mock("../src/queues/connection.js", () => ({
  getRabbitChannel: mocks.getRabbitChannel,
}));

import { getSystemStats } from "../src/services/stats.service.js";

describe("getSystemStats", () => {
  const channel = { assertQueue: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockResolvedValue({
      rows: [
        {
          total_jobs: 12,
          completed_jobs: 7,
          failed_jobs: 1,
          pending_jobs: 3,
          processing_jobs: 1,
          average_processing_time_seconds: "2.5",
          processing_duration_count: 7,
          processing_duration_sum_seconds: "17.5",
        },
      ],
    });
    channel.assertQueue.mockResolvedValue({
      messageCount: 4,
      consumerCount: 2,
    });
    mocks.getRabbitChannel.mockResolvedValue(channel);
  });

  it("combines persistent job statistics with RabbitMQ queue depth", async () => {
    const stats = await getSystemStats();

    expect(stats).toEqual({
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
    });
    expect(mocks.query).toHaveBeenCalledOnce();
    expect(channel.assertQueue).toHaveBeenCalledWith("image.processing.test", {
      durable: true,
    });
  });

  it("returns zero counts and duration for an empty jobs table", async () => {
    mocks.query.mockResolvedValue({
      rows: [
        {
          total_jobs: 0,
          completed_jobs: 0,
          failed_jobs: 0,
          pending_jobs: 0,
          processing_jobs: 0,
          average_processing_time_seconds: null,
          processing_duration_count: 0,
          processing_duration_sum_seconds: null,
        },
      ],
    });
    channel.assertQueue.mockResolvedValue({
      messageCount: 0,
      consumerCount: 0,
    });

    await expect(getSystemStats()).resolves.toMatchObject({
      totalJobs: 0,
      averageProcessingTimeSeconds: 0,
      processingDurationCount: 0,
      processingDurationSumSeconds: 0,
      rabbitmqQueueDepth: 0,
      rabbitmqConsumers: 0,
    });
  });

  it("reports the stats service unavailable when PostgreSQL fails", async () => {
    mocks.query.mockRejectedValue(new Error("database unavailable"));

    await expect(getSystemStats()).rejects.toMatchObject({
      name: "StatsUnavailableError",
      statusCode: 503,
    });
    expect(channel.assertQueue).not.toHaveBeenCalled();
  });

  it("reports the stats service unavailable when RabbitMQ fails", async () => {
    channel.assertQueue.mockRejectedValue(new Error("broker unavailable"));

    await expect(getSystemStats()).rejects.toMatchObject({
      name: "StatsUnavailableError",
      statusCode: 503,
    });
  });
});
