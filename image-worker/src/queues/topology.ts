
import { env } from "../config/env.js";
import { getRabbitChannel } from "./connection.js";

export async function setupQueueTopology(): Promise<void> {
  const channel = await getRabbitChannel();

  // Existing queue used by Image API.
  // Do not change its existing declaration arguments.
  await channel.assertQueue(env.IMAGE_PROCESSING_QUEUE, {
    durable: true,
  });

  // Failed jobs wait here before returning to the main queue.
  await channel.assertQueue(env.RETRY_QUEUE, {
    durable: true,
    arguments: {
      "x-message-ttl": env.RETRY_DELAY_MS,
      "x-dead-letter-exchange": "",
      "x-dead-letter-routing-key": env.IMAGE_PROCESSING_QUEUE,
    },
  });

  // Permanently failed jobs will be routed here by the consumer.
  await channel.assertQueue(env.DLQ_QUEUE, {
    durable: true,
  });

  console.log("RabbitMQ queue topology initialized");

  console.log({
    mainQueue: env.IMAGE_PROCESSING_QUEUE,
    retryQueue: env.RETRY_QUEUE,
    deadLetterQueue: env.DLQ_QUEUE,
    retryDelayMs: env.RETRY_DELAY_MS,
  });
}
