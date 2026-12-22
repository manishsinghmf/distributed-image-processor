import amqp, { type ConfirmChannel } from "amqplib";

import { env } from "../config/env.js";
import type { ImageOperations } from "../types/imageOperations.js";

export interface ImageProcessingMessage {
  jobId: string;
  originalRustfsKey: string;
  mimeType: string;
  operations: ImageOperations;
}

let channel: ConfirmChannel | undefined;

async function getChannel(): Promise<ConfirmChannel> {
  if (channel) {
    return channel;
  }

  const newConnection = await amqp.connect(env.RABBITMQ_URL);

  const newChannel = await newConnection.createConfirmChannel();

  await newChannel.assertQueue(env.IMAGE_PROCESSING_QUEUE, {
    durable: true,
  });

  channel = newChannel;
  return newChannel;
}

export async function publishImageJob(
  message: ImageProcessingMessage,
): Promise<void> {
  const rabbitChannel = await getChannel();

  const payload = Buffer.from(JSON.stringify(message));

  await new Promise<void>((resolve, reject) => {
    rabbitChannel.sendToQueue(
      env.IMAGE_PROCESSING_QUEUE,
      payload,
      {
        persistent: true,
        contentType: "application/json",
        messageId: message.jobId,
        timestamp: Date.now(),
      },
      (error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      },
    );
  });
}
