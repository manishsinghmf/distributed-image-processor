import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4003),
  DATABASE_URL: z.string().url(),
  RABBITMQ_URL: z.string().url(),
  IMAGE_PROCESSING_QUEUE: z.string().min(1),
  IMAGE_API_BASE_URL: z.string().url().default("http://localhost:4001"),
  AUTH_API_BASE_URL: z.string().url().default("http://localhost:4002"),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  JWT_PUBLIC_KEY: z
    .string()
    .min(1)
    .transform((key) => key.replace(/\\n/g, "\n")),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid Stats API environment configuration:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;
