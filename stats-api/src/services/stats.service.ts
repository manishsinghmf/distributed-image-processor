import { env } from "../config/env.js";
import pool from "../db/pool.js";
import { getRabbitChannel } from "../queues/connection.js";

export interface SystemStats {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  pendingJobs: number;
  processingJobs: number;
  averageProcessingTimeSeconds: number;
  processingDurationCount: number;
  processingDurationSumSeconds: number;
  rabbitmqQueueDepth: number;
  rabbitmqConsumers: number;
}

interface StatsRow {
  total_jobs: number | string;
  completed_jobs: number | string;
  failed_jobs: number | string;
  pending_jobs: number | string;
  processing_jobs: number | string;
  average_processing_time_seconds: number | string | null;
  processing_duration_count: number | string;
  processing_duration_sum_seconds: number | string | null;
}

export class StatsUnavailableError extends Error {
  readonly statusCode = 503;

  constructor(cause: unknown) {
    super("Stats dependencies are unavailable", { cause });
    this.name = "StatsUnavailableError";
  }
}

function asNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function getSystemStats(): Promise<SystemStats> {
  try {
    const result = await pool.query<StatsRow>(`
      SELECT
        COUNT(*)::int AS total_jobs,
        COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS completed_jobs,
        COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS failed_jobs,
        COUNT(*) FILTER (WHERE "status" = 'PENDING')::int AS pending_jobs,
        COUNT(*) FILTER (WHERE "status" = 'PROCESSING')::int AS processing_jobs,
        COALESCE(
          AVG(EXTRACT(EPOCH FROM ("completedAt" - "startedAt")))
            FILTER (WHERE "status" = 'COMPLETED'
              AND "startedAt" IS NOT NULL AND "completedAt" IS NOT NULL),
          0
        )::float8 AS average_processing_time_seconds,
        COUNT(*) FILTER (WHERE "status" = 'COMPLETED'
          AND "startedAt" IS NOT NULL AND "completedAt" IS NOT NULL)::int
          AS processing_duration_count,
        COALESCE(
          SUM(EXTRACT(EPOCH FROM ("completedAt" - "startedAt")))
            FILTER (WHERE "status" = 'COMPLETED'
              AND "startedAt" IS NOT NULL AND "completedAt" IS NOT NULL),
          0
        )::float8 AS processing_duration_sum_seconds
      FROM image_jobs
    `);

    const row = result.rows[0];
    const channel = await getRabbitChannel();
    const queue = await channel.assertQueue(env.IMAGE_PROCESSING_QUEUE, {
      durable: true,
    });

    return {
      totalJobs: asNumber(row?.total_jobs),
      completedJobs: asNumber(row?.completed_jobs),
      failedJobs: asNumber(row?.failed_jobs),
      pendingJobs: asNumber(row?.pending_jobs),
      processingJobs: asNumber(row?.processing_jobs),
      averageProcessingTimeSeconds: asNumber(
        row?.average_processing_time_seconds,
      ),
      processingDurationCount: asNumber(row?.processing_duration_count),
      processingDurationSumSeconds: asNumber(
        row?.processing_duration_sum_seconds,
      ),
      rabbitmqQueueDepth: queue.messageCount,
      rabbitmqConsumers: queue.consumerCount,
    };
  } catch (error) {
    throw new StatsUnavailableError(error);
  }
}
