
import pool from "./db/pool.js";
import { env } from "./config/env.js";

async function startWorker() {
  try {
    const result = await pool.query("SELECT current_database() AS database");

    console.log("Worker configuration loaded");
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Database connected: ${result.rows[0].database}`);
    console.log(`Worker concurrency: ${env.WORKER_CONCURRENCY}`);
    console.log(`RabbitMQ prefetch: ${env.WORKER_PREFETCH}`);

    await pool.end();
  } catch (error) {
    console.error("Worker initialization failed:", error);
    await pool.end();
    process.exit(1);
  }
}

startWorker();
