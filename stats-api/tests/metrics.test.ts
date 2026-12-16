import { describe, expect, it } from "vitest";
import { formatPrometheusMetrics } from "../src/metrics/prometheus.js";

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

describe("formatPrometheusMetrics", () => {
  it("renders job, duration, and queue metrics in Prometheus text format", () => {
    const metrics = formatPrometheusMetrics(stats);

    expect(metrics).toContain("# TYPE jobs_submitted_total counter");
    expect(metrics).toContain("jobs_submitted_total 12");
    expect(metrics).toContain("jobs_processed_total 7");
    expect(metrics).toContain("jobs_failed_total 1");
    expect(metrics).toContain("jobs_pending 3");
    expect(metrics).toContain("jobs_processing 1");
    expect(metrics).toContain("rabbitmq_queue_messages_ready 4");
    expect(metrics).toContain("rabbitmq_queue_consumers 2");
    expect(metrics).toContain("job_processing_duration_seconds_count 7");
    expect(metrics).toContain("job_processing_duration_seconds_sum 17.5");
    expect(metrics).toContain("images_processed_total 7");
  });

  it("escapes non-finite duration values as zero", () => {
    const metrics = formatPrometheusMetrics({
      ...stats,
      processingDurationSumSeconds: Number.NaN,
    });

    expect(metrics).toContain("job_processing_duration_seconds_sum 0");
  });
});
