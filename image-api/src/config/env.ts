import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(4001),

  DATABASE_URL: z.string().url(),

  RUSTFS_ENDPOINT: z.string().url(),

  RUSTFS_REGION: z.string().default("us-east-1"),

  RUSTFS_BUCKET: z.string().min(1),

  RUSTFS_ACCESS_KEY: z.string().min(1),

  RUSTFS_SECRET_KEY: z.string().min(1),

  RABBITMQ_USER: z.string().min(1),

  RABBITMQ_PASSWORD: z.string().min(1),

  RABBITMQ_URL: z.string().url(),

  IMAGE_PROCESSING_QUEUE: z.string().min(1),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  JWT_PUBLIC_KEY: z
    .string()
    .min(1)
    .transform((key) => key.replace(/\\n/g, "\n")),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;
