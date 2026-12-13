
import amqp, {
  type ConfirmChannel,
  type Connection,
} from "amqplib";

import { env } from "../config/env.js";

export interface ImageProcessingMessage {
  jobId: string;
  originalRustfsKey: string;
  mimeType: string;
  operations: {
    resize?: {
      width: number;
      height: number;
    };
    grayscale?: boolean;
  };
}

let connection: Connection | undefined;
let channel: ConfirmChannel | undefined;

async function getChannel(): Promise<ConfirmChannel> {
  if (channel) {
    return channel;
  }

  const connection = await amqp.connect(env.RABBITMQ_URL);

  channel = await connection.createConfirmChannel();

  await channel.assertQueue(env.IMAGE_PROCESSING_QUEUE, {
    durable: true,
  });

  return channel;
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
