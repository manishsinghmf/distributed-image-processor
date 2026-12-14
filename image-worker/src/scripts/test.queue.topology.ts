
import {
  getRabbitChannel,
  closeRabbitMQ,
} from "../queues/connection.js";

import { setupQueueTopology } from "../queues/topology.js";

async function testQueueTopology() {
  let exitCode = 0;

  try {
    await setupQueueTopology();

    const channel = await getRabbitChannel();

    for (const queueName of [
      "image.processing",
      "image.processing.retry",
      "image.processing.dlq",
    ]) {
      const result = await channel.checkQueue(queueName);

      console.log(`${queueName}:`, {
        messages: result.messageCount,
        consumers: result.consumerCount,
      });
    }

    console.log("Queue topology test passed");
  } catch (error) {
    console.error("Queue topology test failed:", error);
    exitCode = 1;
  } finally {
    await closeRabbitMQ();
  }

  process.exitCode = exitCode;
}

await testQueueTopology();
