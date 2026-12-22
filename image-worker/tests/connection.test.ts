import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock("amqplib", () => ({ default: { connect: mocks.connect } }));

import { closeRabbitMQ, getRabbitChannel } from "../src/queues/connection.js";

type Listener = (...args: unknown[]) => void;

function makeEventSource() {
  const listeners = new Map<string, Listener>();
  return {
    on: vi.fn((event: string, listener: Listener) => {
      listeners.set(event, listener);
    }),
    emit: (event: string, ...args: unknown[]) =>
      listeners.get(event)?.(...args),
  };
}

function makeChannel() {
  return {
    ...makeEventSource(),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

function makeConnection(channel = makeChannel()) {
  return {
    ...makeEventSource(),
    createChannel: vi.fn().mockResolvedValue(channel),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

describe("RabbitMQ connection lifecycle", () => {
  beforeEach(async () => {
    await closeRabbitMQ();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await closeRabbitMQ();
  });

  it("creates a connection and reuses the cached channel", async () => {
    const channel = makeChannel();
    const connection = makeConnection(channel);
    mocks.connect.mockResolvedValue(connection);

    const first = await getRabbitChannel();
    const second = await getRabbitChannel();

    expect(first).toBe(channel);
    expect(second).toBe(channel);
    expect(mocks.connect).toHaveBeenCalledOnce();
    expect(connection.createChannel).toHaveBeenCalledOnce();
  });

  it("recreates the channel on the existing connection after channel close", async () => {
    const firstChannel = makeChannel();
    const secondChannel = makeChannel();
    const connection = makeConnection(firstChannel);
    connection.createChannel
      .mockResolvedValueOnce(firstChannel)
      .mockResolvedValueOnce(secondChannel);
    mocks.connect.mockResolvedValue(connection);

    await getRabbitChannel();
    firstChannel.emit("close");
    const result = await getRabbitChannel();

    expect(result).toBe(secondChannel);
    expect(mocks.connect).toHaveBeenCalledOnce();
    expect(connection.createChannel).toHaveBeenCalledTimes(2);
  });

  it("reconnects after the connection closes", async () => {
    const firstConnection = makeConnection();
    const secondConnection = makeConnection();
    mocks.connect
      .mockResolvedValueOnce(firstConnection)
      .mockResolvedValueOnce(secondConnection);

    await getRabbitChannel();
    firstConnection.emit("close");
    const result = await getRabbitChannel();

    expect(result).toBe(
      await secondConnection.createChannel.mock.results[0]?.value,
    );
    expect(mocks.connect).toHaveBeenCalledTimes(2);
  });

  it("closes channel and connection, tolerating close errors", async () => {
    const channel = makeChannel();
    const connection = makeConnection(channel);
    channel.close.mockRejectedValue(new Error("channel close failed"));
    connection.close.mockRejectedValue(new Error("connection close failed"));
    mocks.connect.mockResolvedValue(connection);
    await getRabbitChannel();

    await expect(closeRabbitMQ()).resolves.toBeUndefined();

    expect(channel.close).toHaveBeenCalledOnce();
    expect(connection.close).toHaveBeenCalledOnce();
  });

  it("logs connection and channel errors", async () => {
    const channel = makeChannel();
    const connection = makeConnection(channel);
    mocks.connect.mockResolvedValue(connection);
    const errorLog = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    await getRabbitChannel();

    connection.emit("error", new Error("connection error"));
    channel.emit("error", new Error("channel error"));

    expect(errorLog).toHaveBeenCalledTimes(2);
  });
});
