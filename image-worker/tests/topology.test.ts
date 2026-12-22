import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getRabbitChannel: vi.fn() }));

vi.mock("../src/queues/connection.js", () => ({
  getRabbitChannel: mocks.getRabbitChannel,
}));

import { setupQueueTopology } from "../src/queues/topology.js";

describe("setupQueueTopology", () => {
  const assertQueue = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    assertQueue.mockResolvedValue({});
    mocks.getRabbitChannel.mockResolvedValue({ assertQueue });
  });

  it("declares durable processing, retry, and dead-letter queues", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await setupQueueTopology();

    expect(assertQueue).toHaveBeenNthCalledWith(1, "image.processing.test", {
      durable: true,
    });
    expect(assertQueue).toHaveBeenNthCalledWith(
      2,
      "image.processing.retry.test",
      {
        durable: true,
        arguments: {
          "x-message-ttl": 30000,
          "x-dead-letter-exchange": "",
          "x-dead-letter-routing-key": "image.processing.test",
        },
      },
    );
    expect(assertQueue).toHaveBeenNthCalledWith(
      3,
      "image.processing.dlq.test",
      {
        durable: true,
      },
    );
    expect(log).toHaveBeenCalledTimes(2);
  });

  it("propagates broker errors while declaring the topology", async () => {
    const error = new Error("queue declaration failed");
    assertQueue.mockRejectedValueOnce(error);

    await expect(setupQueueTopology()).rejects.toBe(error);
    expect(assertQueue).toHaveBeenCalledOnce();
  });
});
