import app from "./app.js";
import { env } from "./config/env.js";
import pool from "./db/pool.js";
import { closeRabbitMQ, getRabbitChannel } from "./queues/connection.js";

async function startServer(): Promise<void> {
  try {
    await pool.query("SELECT 1");
    await getRabbitChannel();

    const server = app.listen(env.PORT, () => {
      console.log(`Stats API listening on port ${env.PORT}`);
    });

    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} received. Shutting down Stats API...`);
      server.close(() => {
        void Promise.all([closeRabbitMQ(), pool.end()]).then(() => {
          process.exit(0);
        });
      });
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Stats API startup failed:", error);
    await closeRabbitMQ();
    await pool.end();
    process.exitCode = 1;
  }
}

void startServer();
