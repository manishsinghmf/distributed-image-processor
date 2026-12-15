import type { ConsumeMessage } from "amqplib";
import sharp from "sharp";
import { z } from "zod";
import pool from "../db/pool.js";
import { env } from "../config/env.js";
import { downloadObject, uploadObject } from "../storage/rustfs.js";
import { getRabbitChannel } from "./connection.js";

const imageJobMessageSchema = z.object({
  jobId: z.string().min(1),
  originalRustfsKey: z.string().min(1),
  mimeType: z.string().min(1),
  operations: z.object({
    resize: z
      .object({
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      })
      .optional(),
    grayscale: z.boolean().optional(),
  }),
});

type ImageJobMessage = z.infer<typeof imageJobMessageSchema>;

function parseRetryCount(message: ConsumeMessage): number {
  const rawRetryCount = message.properties.headers?.["x-retry-count"];
  const retryCount = Number(rawRetryCount ?? 0);

  return Number.isSafeInteger(retryCount) && retryCount >= 0 ? retryCount : 0;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function routeToDeadLetterQueue(
  channel: Awaited<ReturnType<typeof getRabbitChannel>>,
  message: ConsumeMessage,
  retryCount: number,
): Promise<void> {
  await channel.sendToQueue(env.DLQ_QUEUE, message.content, {
    persistent: true,
    contentType: message.properties.contentType ?? "application/json",
    messageId: message.properties.messageId,
    headers: {
      ...message.properties.headers,
      "x-retry-count": retryCount,
    },
  });
  channel.ack(message);
}

async function updateFailureStatus(
  jobId: string,
  status: "PENDING" | "FAILED",
  errorMessage: string,
): Promise<void> {
  await pool.query(
    `UPDATE image_jobs
     SET "status" = $1, "errorMessage" = $2, "updatedAt" = NOW()
     WHERE "id" = $3`,
    [status, errorMessage, jobId],
  );
}

async function processJob(
  channel: Awaited<ReturnType<typeof getRabbitChannel>>,
  message: ConsumeMessage,
  job: ImageJobMessage,
): Promise<void> {
  const update = await pool.query<{ attempts: number }>(
    `UPDATE image_jobs
     SET "status" = 'PROCESSING', "attempts" = "attempts" + 1,
         "startedAt" = NOW(), "updatedAt" = NOW()
     WHERE "id" = $1
     RETURNING "attempts"`,
    [job.jobId],
  );

  if (update.rowCount === 0) {
    throw new Error(`Image job not found: ${job.jobId}`);
  }

  const original = await downloadObject(job.originalRustfsKey);
  let processor = sharp(original);

  if (job.operations.resize) {
    processor = processor.resize(
      job.operations.resize.width,
      job.operations.resize.height,
      { fit: "inside", withoutEnlargement: true },
    );
  }

  if (job.operations.grayscale) {
    processor = processor.grayscale();
  }

  const processedImage = await processor.toBuffer();
  const processedRustfsKey = `processed/${job.jobId}`;

  await uploadObject({
    key: processedRustfsKey,
    body: processedImage,
    contentType: job.mimeType,
  });

  await pool.query(
    `UPDATE image_jobs
     SET "status" = 'COMPLETED', "processedRustfsKey" = $1,
         "completedAt" = NOW(), "updatedAt" = NOW(), "errorMessage" = NULL
     WHERE "id" = $2`,
    [processedRustfsKey, job.jobId],
  );

  channel.ack(message);
}

async function handleMessage(
  channel: Awaited<ReturnType<typeof getRabbitChannel>>,
  message: ConsumeMessage | null,
): Promise<void> {
  if (!message) return;

  const retryCount = parseRetryCount(message);
  let job: ImageJobMessage;

  try {
    job = imageJobMessageSchema.parse(JSON.parse(message.content.toString()));
  } catch (error) {
    console.error("Invalid image job message; moving it to the DLQ:", error);
    await routeToDeadLetterQueue(channel, message, retryCount);
    return;
  }

  try {
    await processJob(channel, message, job);
  } catch (error) {
    const exhaustedRetries = retryCount >= env.MAX_RETRIES;
    const nextStatus = exhaustedRetries ? "FAILED" : "PENDING";

    try {
      await updateFailureStatus(job.jobId, nextStatus, errorText(error));
    } catch (statusError) {
      console.error(`Could not update failed job ${job.jobId}:`, statusError);
    }

    await channel.sendToQueue(env[exhaustedRetries ? "DLQ_QUEUE" : "RETRY_QUEUE"], message.content, {
      persistent: true,
      contentType: message.properties.contentType ?? "application/json",
      messageId: message.properties.messageId ?? job.jobId,
      headers: {
        ...message.properties.headers,
        "x-retry-count": exhaustedRetries ? retryCount : retryCount + 1,
        "x-last-error": errorText(error),
      },
    });

    channel.ack(message);
  }
}

export async function startImageConsumer(): Promise<void> {
  const channel = await getRabbitChannel();
  let activeJobs = 0;
  const waitingJobs: Array<() => void> = [];

  const dispatch = async (message: ConsumeMessage | null): Promise<void> => {
    if (!message) {
      await handleMessage(channel, message);
      return;
    }

    if (activeJobs >= env.WORKER_CONCURRENCY) {
      await new Promise<void>((resolve) => waitingJobs.push(resolve));
    } else {
      activeJobs += 1;
    }

    try {
      await handleMessage(channel, message);
    } finally {
      const nextJob = waitingJobs.shift();
      if (nextJob) {
        nextJob();
      } else {
        activeJobs -= 1;
      }
    }
  };

  await channel.prefetch(env.WORKER_PREFETCH);
  await channel.consume(
    env.IMAGE_PROCESSING_QUEUE,
    dispatch,
    { noAck: false },
  );
}
