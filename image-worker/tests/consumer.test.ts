import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { ConsumeMessage } from "amqplib";

const mocks = vi.hoisted(() => ({
  getRabbitChannel: vi.fn(),
  query: vi.fn(),
  downloadObject: vi.fn(),
  uploadObject: vi.fn(),
  env: {
    IMAGE_PROCESSING_QUEUE: "image.processing.test",
    RETRY_QUEUE: "image.processing.retry.test",
    DLQ_QUEUE: "image.processing.dlq.test",
    WORKER_CONCURRENCY: 2,
    WORKER_PREFETCH: 2,
    MAX_RETRIES: 3,
  },
}));

vi.mock("../src/queues/connection.js", () => ({
  getRabbitChannel: mocks.getRabbitChannel,
}));
vi.mock("../src/db/pool.js", () => ({ default: { query: mocks.query } }));
vi.mock("../src/storage/rustfs.js", () => ({
  downloadObject: mocks.downloadObject,
  uploadObject: mocks.uploadObject,
}));
vi.mock("../src/config/env.js", () => ({ env: mocks.env }));

import { startImageConsumer } from "../src/queues/image.consumer.js";

const channel = {
  prefetch: vi.fn(),
  consume: vi.fn(),
  ack: vi.fn(),
  sendToQueue: vi.fn(),
};

let deliveryHandler:
  ((message: ConsumeMessage | null) => Promise<void>) | undefined;

const job = {
  jobId: "job-123",
  originalRustfsKey: "originals/source.png",
  mimeType: "image/png",
  operations: { resize: { width: 1, height: 1 }, grayscale: true },
};

function makeMessage(
  body: string | object = job,
  headers: Record<string, unknown> = {},
): ConsumeMessage {
  const content = typeof body === "string" ? body : JSON.stringify(body);
  return {
    content: Buffer.from(content),
    fields: { deliveryTag: 1 } as ConsumeMessage["fields"],
    properties: { headers } as ConsumeMessage["properties"],
  };
}

async function startAndGetHandler() {
  await startImageConsumer();
  if (!deliveryHandler) throw new Error("Consumer handler was not registered");
  return deliveryHandler;
}

describe("RabbitMQ image consumer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(mocks.env, {
      IMAGE_PROCESSING_QUEUE: "image.processing.test",
      RETRY_QUEUE: "image.processing.retry.test",
      DLQ_QUEUE: "image.processing.dlq.test",
      WORKER_CONCURRENCY: 2,
      WORKER_PREFETCH: 2,
      MAX_RETRIES: 3,
    });
    deliveryHandler = undefined;
    channel.consume.mockImplementation(async (_queue, handler) => {
      deliveryHandler = handler;
      return { consumerTag: "test-consumer" };
    });
    mocks.getRabbitChannel.mockResolvedValue(channel);
    mocks.query.mockResolvedValue({ rows: [{ attempts: 1 }] });
    mocks.uploadObject.mockResolvedValue(undefined);
  });

  it("sets configured prefetch and registers a manual-ack consumer", async () => {
    await startImageConsumer();

    expect(channel.prefetch).toHaveBeenCalledWith(2);
    expect(channel.consume).toHaveBeenCalledWith(
      "image.processing.test",
      expect.any(Function),
      { noAck: false },
    );
  });

  it("processes an image, stores the result, updates the job, and acknowledges it", async () => {
    const source = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 255, g: 20, b: 10 },
      },
    })
      .png()
      .toBuffer();
    mocks.downloadObject.mockResolvedValue(source);
    const handle = await startAndGetHandler();
    const message = makeMessage();

    await handle(message);

    expect(mocks.downloadObject).toHaveBeenCalledWith("originals/source.png");
    expect(mocks.uploadObject).toHaveBeenCalledOnce();
    const uploaded = mocks.uploadObject.mock.calls[0][0];
    expect(uploaded).toMatchObject({
      key: "processed/job-123",
      contentType: "image/png",
    });
    const output = await sharp(uploaded.body)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(output.info.width).toBe(1);
    expect(output.info.height).toBe(1);
    expect(output.data[0]).toBe(output.data[1]);
    expect(output.data[1]).toBe(output.data[2]);
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(mocks.query.mock.calls[0][0]).toContain("'PROCESSING'");
    expect(mocks.query.mock.calls[1][0]).toContain("'COMPLETED'");
    expect(mocks.query.mock.calls[1][1]).toEqual([
      "processed/job-123",
      "job-123",
    ]);
    expect(channel.ack).toHaveBeenCalledWith(message);
    expect(channel.sendToQueue).not.toHaveBeenCalled();
  });

  it("accepts all supported Sharp options from a RabbitMQ message", async () => {
    const source = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: { r: 90, g: 100, b: 120 },
      },
    })
      .png()
      .toBuffer();
    mocks.downloadObject.mockResolvedValue(source);
    const handle = await startAndGetHandler();
    const message = makeMessage({
      ...job,
      operations: {
        blur: 1.5,
        edgeDetection: true,
        brightness: 1.2,
        contrast: 0.8,
      },
    });

    await handle(message);

    expect(mocks.uploadObject).toHaveBeenCalledOnce();
    expect(channel.ack).toHaveBeenCalledWith(message);
    expect(channel.sendToQueue).not.toHaveBeenCalled();
  });

  it("dead-letters a message with invalid operation parameters", async () => {
    const handle = await startAndGetHandler();
    const message = makeMessage({
      ...job,
      operations: { blur: -2 },
    });

    await handle(message);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      "image.processing.dlq.test",
      message.content,
      expect.objectContaining({ persistent: true }),
    );
    expect(mocks.downloadObject).not.toHaveBeenCalled();
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it("routes a processing failure to retry and acknowledges the original message", async () => {
    mocks.downloadObject.mockRejectedValue(new Error("RustFS unavailable"));
    const handle = await startAndGetHandler();
    const message = makeMessage();

    await handle(message);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      "image.processing.retry.test",
      message.content,
      expect.objectContaining({
        persistent: true,
        headers: expect.objectContaining({ "x-retry-count": 1 }),
      }),
    );
    expect(mocks.query.mock.calls[1][1]).toEqual([
      "PENDING",
      "RustFS unavailable",
      "job-123",
    ]);
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it("marks a job failed and dead-letters it after the retry limit", async () => {
    mocks.downloadObject.mockRejectedValue(new Error("invalid image data"));
    const handle = await startAndGetHandler();
    const message = makeMessage(job, { "x-retry-count": 3 });

    await handle(message);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      "image.processing.dlq.test",
      message.content,
      expect.objectContaining({ persistent: true }),
    );
    expect(mocks.query.mock.calls[1][1]).toEqual([
      "FAILED",
      "invalid image data",
      "job-123",
    ]);
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it("dead-letters malformed messages without attempting database work", async () => {
    const handle = await startAndGetHandler();
    const message = makeMessage("not-json");

    await handle(message);

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      "image.processing.dlq.test",
      message.content,
      expect.objectContaining({ persistent: true }),
    );
    expect(mocks.query).not.toHaveBeenCalled();
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it("does not acknowledge if routing a failed message also fails", async () => {
    mocks.downloadObject.mockRejectedValue(new Error("RustFS unavailable"));
    channel.sendToQueue.mockImplementation(() => {
      throw new Error("RabbitMQ publish failed");
    });
    const handle = await startAndGetHandler();

    await expect(handle(makeMessage())).rejects.toThrow(
      "RabbitMQ publish failed",
    );
    expect(channel.ack).not.toHaveBeenCalled();
  });

  it("limits active image processing to the configured worker concurrency", async () => {
    mocks.env.WORKER_CONCURRENCY = 1;
    const source = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 20, g: 30, b: 40 },
      },
    })
      .png()
      .toBuffer();
    const resolvers: Array<(image: Buffer) => void> = [];
    mocks.downloadObject.mockImplementation(
      () => new Promise<Buffer>((resolve) => resolvers.push(resolve)),
    );
    const handle = await startAndGetHandler();

    const first = handle(makeMessage());
    await vi.waitFor(() => expect(resolvers).toHaveLength(1));
    const second = handle(makeMessage());
    const third = handle(makeMessage());
    await Promise.resolve();
    expect(resolvers).toHaveLength(1);

    resolvers[0](source);
    await vi.waitFor(() => expect(resolvers).toHaveLength(2));
    resolvers[1](source);
    await vi.waitFor(() => expect(resolvers).toHaveLength(3));
    resolvers[2](source);
    await Promise.all([first, second, third]);
    expect(mocks.downloadObject).toHaveBeenCalledTimes(3);
  });
});
