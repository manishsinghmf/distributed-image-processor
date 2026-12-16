import amqp, { type Channel, type ChannelModel } from "amqplib";
import { env } from "../config/env.js";

let connection: ChannelModel | null = null;
let channel: Channel | null = null;

export async function getRabbitChannel(): Promise<Channel> {
  if (channel) return channel;

  if (!connection) {
    const newConnection = await amqp.connect(env.RABBITMQ_URL);
    newConnection.on("error", (error: Error) => {
      console.error("RabbitMQ connection error:", error);
    });
    newConnection.on("close", () => {
      connection = null;
      channel = null;
    });
    connection = newConnection;
  }

  if (!connection) {
    throw new Error("RabbitMQ connection is unavailable");
  }

  const newChannel = await connection.createChannel();
  newChannel.on("error", (error: Error) => {
    console.error("RabbitMQ channel error:", error);
  });
  newChannel.on("close", () => {
    channel = null;
  });
  channel = newChannel;
  return newChannel;
}

export async function closeRabbitMQ(): Promise<void> {
  const activeChannel = channel;
  const activeConnection = connection;
  channel = null;
  connection = null;

  if (activeChannel) await activeChannel.close().catch(() => undefined);
  if (activeConnection) await activeConnection.close().catch(() => undefined);
}
