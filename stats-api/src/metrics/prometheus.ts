import type { SystemStats } from "../services/stats.service.js";

function metricValue(value: number): string {
  return Number.isFinite(value) ? String(value) : "0";
}

export function formatPrometheusMetrics(stats: SystemStats): string {
  return [
    "# HELP jobs_submitted_total Total image jobs submitted.",
    "# TYPE jobs_submitted_total counter",
    `jobs_submitted_total ${metricValue(stats.totalJobs)}`,
    "# HELP jobs_processed_total Image jobs completed successfully.",
    "# TYPE jobs_processed_total counter",
    `jobs_processed_total ${metricValue(stats.completedJobs)}`,
    "# HELP jobs_failed_total Image jobs that failed permanently.",
    "# TYPE jobs_failed_total counter",
    `jobs_failed_total ${metricValue(stats.failedJobs)}`,
    "# HELP images_processed_total Images processed successfully.",
    "# TYPE images_processed_total counter",
    `images_processed_total ${metricValue(stats.completedJobs)}`,
    "# HELP jobs_pending Image jobs waiting to be processed.",
    "# TYPE jobs_pending gauge",
    `jobs_pending ${metricValue(stats.pendingJobs)}`,
    "# HELP jobs_processing Image jobs currently being processed.",
    "# TYPE jobs_processing gauge",
    `jobs_processing ${metricValue(stats.processingJobs)}`,
    "# HELP rabbitmq_queue_messages_ready Messages ready in the image processing queue.",
    "# TYPE rabbitmq_queue_messages_ready gauge",
    `rabbitmq_queue_messages_ready ${metricValue(stats.rabbitmqQueueDepth)}`,
    "# HELP rabbitmq_queue_consumers Consumers registered on the image processing queue.",
    "# TYPE rabbitmq_queue_consumers gauge",
    `rabbitmq_queue_consumers ${metricValue(stats.rabbitmqConsumers)}`,
    "# HELP job_processing_duration_seconds Processing time for completed image jobs.",
    "# TYPE job_processing_duration_seconds summary",
    `job_processing_duration_seconds_count ${metricValue(stats.processingDurationCount)}`,
    `job_processing_duration_seconds_sum ${metricValue(stats.processingDurationSumSeconds)}`,
    "",
  ].join("\n");
}
