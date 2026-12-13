
import app from "./app.js";
import { env } from "./config/env.js";
import prisma from "./config/prisma.js";

async function startServer() {
  try {
    await prisma.$connect();

    const server = app.listen(env.PORT, () => {
      console.log(`Image API server running on port ${env.PORT}`);
    });

    const shutdown = (signal: string) => {
      console.log(`${signal} received. Shutting down...`);

      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start Image API:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

startServer();
