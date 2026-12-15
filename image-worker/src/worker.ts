import { env } from "./config/env.js";
import pool from "./db/pool.js";
import { startImageConsumer } from "./queues/image.consumer.js";
import { setupQueueTopology } from "./queues/topology.js";

export async function startWorker(): Promise<void> {
  const result = await pool.query("SELECT current_database() AS database");

  console.log("Worker configuration loaded");
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`Database connected: ${result.rows[0].database}`);
  console.log(`Worker concurrency: ${env.WORKER_CONCURRENCY}`);
  console.log(`RabbitMQ prefetch: ${env.WORKER_PREFETCH}`);

  await setupQueueTopology();
  await startImageConsumer();
  console.log(`Consuming image jobs from ${env.IMAGE_PROCESSING_QUEUE}`);
}
