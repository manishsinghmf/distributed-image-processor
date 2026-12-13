
import amqp from "amqplib";

const url = process.env.RABBITMQ_URL;
const queue = process.env.IMAGE_PROCESSING_QUEUE ?? "image.processing";

if (!url) {
  throw new Error("RABBITMQ_URL is missing");
}

const connection = await amqp.connect(url);
const channel = await connection.createConfirmChannel();

await channel.assertQueue(queue, { durable: true });

const message = {
  jobId: "rabbitmq-test-job",
  originalRustfsKey: "originals/test.png",
  mimeType: "image/png",
  operations: {
    resize: { width: 800, height: 600 },
    grayscale: true,
  },
};

channel.sendToQueue(
  queue,
  Buffer.from(JSON.stringify(message)),
  {
    persistent: true,
    contentType: "application/json",
    messageId: message.jobId,
  },
);

await channel.waitForConfirms();

console.log("Message published and confirmed:", message.jobId);

await channel.close();
await connection.close();
