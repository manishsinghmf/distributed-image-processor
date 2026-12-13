
import {
  getRabbitChannel,
  closeRabbitMQ,
} from "../queues/connection.js";

async function testRabbitMQ() {
  try {
    const channel = await getRabbitChannel();

    console.log("RabbitMQ connection successful");
    console.log("Channel created successfully");

    await channel.checkQueue("image.processing");

    console.log("Image processing queue exists");
  } catch (error) {
    console.error("RabbitMQ test failed:", error);
    process.exitCode = 1;
  } finally {
    await closeRabbitMQ();
  }
}

await testRabbitMQ();
