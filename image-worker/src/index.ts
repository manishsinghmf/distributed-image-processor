import pool from "./db/pool.js";
import { closeRabbitMQ } from "./queues/connection.js";
import { startWorker } from "./worker.js";

async function main(): Promise<void> {
  try {
    await startWorker();

    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} received. Shutting down worker...`);

      void (async () => {
        await closeRabbitMQ();
        await pool.end();
        process.exit(0);
      })();
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Worker startup failed:", error);
    await closeRabbitMQ();
    await pool.end();
    process.exitCode = 1;
  }
}

void main();
