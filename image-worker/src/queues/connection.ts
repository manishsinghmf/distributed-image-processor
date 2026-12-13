
import amqp, {
  type Channel,
  type ChannelModel,
} from "amqplib";

import { env } from "../config/env.js";

let connection: ChannelModel | null = null;
let channel: Channel | null = null;

export async function getRabbitChannel(): Promise<Channel> {
  if (channel) {
    return channel;
  }

  if (!connection) {
    const newConnection = await amqp.connect(env.RABBITMQ_URL);

    newConnection.on("error", (error: Error) => {
      console.error("RabbitMQ connection error:", error);
    });

    newConnection.on("close", () => {
      console.warn("RabbitMQ connection closed");
      connection = null;
      channel = null;
    });

    connection = newConnection;
  }

  const activeConnection = connection;

  if (!activeConnection) {
    throw new Error("RabbitMQ connection is unavailable");
  }

  const newChannel = await activeConnection.createChannel();

  newChannel.on("error", (error: Error) => {
    console.error("RabbitMQ channel error:", error);
  });

  newChannel.on("close", () => {
    console.warn("RabbitMQ channel closed");
    channel = null;
  });

  channel = newChannel;

  return newChannel;
}

export async function closeRabbitMQ(): Promise<void> {
  const currentChannel = channel;
  const currentConnection = connection;

  channel = null;
  connection = null;

  if (currentChannel) {
    await currentChannel.close().catch(() => undefined);
  }

  if (currentConnection) {
    await currentConnection.close().catch(() => undefined);
  }
}
