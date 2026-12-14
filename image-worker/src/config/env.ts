
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  DATABASE_URL: z.string().url(),

  RABBITMQ_URL: z.string().url(),
  IMAGE_PROCESSING_QUEUE: z.string().min(1),

  RUSTFS_ENDPOINT: z.string().url(),
  RUSTFS_REGION: z.string().default("us-east-1"),
  RUSTFS_BUCKET: z.string().min(1),
  RUSTFS_ACCESS_KEY: z.string().min(1),
  RUSTFS_SECRET_KEY: z.string().min(1),

  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(2),
  WORKER_PREFETCH: z.coerce.number().int().positive().default(2),
  MAX_RETRIES: z.coerce.number().int().nonnegative().default(3),

  RETRY_QUEUE: z.string().min(1).default("image.processing.retry"),
  DLQ_QUEUE: z.string().min(1).default("image.processing.dlq"),
  RETRY_DELAY_MS: z.coerce.number().int().positive().default(30000),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid worker environment configuration:");
  console.error(result.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = result.data;
