import app from "./app.js";
import { env } from "./config/env.js";
import pool from "./db/pool.js";

async function startServer() {
  await pool.query("SELECT 1");
  const server = app.listen(env.PORT, () =>
    console.log(`Auth API listening on port ${env.PORT}`),
  );
  const shutdown = () =>
    server.close(() => void pool.end().then(() => process.exit(0)));
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

void startServer().catch((error) => {
  console.error("Auth API startup failed:", error);
  process.exitCode = 1;
});
