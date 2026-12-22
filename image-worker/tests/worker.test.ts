import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  setupQueueTopology: vi.fn(),
  startImageConsumer: vi.fn(),
}));

vi.mock("../src/db/pool.js", () => ({ default: { query: mocks.query } }));
vi.mock("../src/queues/topology.js", () => ({
  setupQueueTopology: mocks.setupQueueTopology,
}));
vi.mock("../src/queues/image.consumer.js", () => ({
  startImageConsumer: mocks.startImageConsumer,
}));

import { startWorker } from "../src/worker.js";

describe("startWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockResolvedValue({
      rows: [{ database: "image_worker_test" }],
    });
    mocks.setupQueueTopology.mockResolvedValue(undefined);
    mocks.startImageConsumer.mockResolvedValue(undefined);
  });

  it("checks the database, declares queue topology, then starts consuming", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await startWorker();

    expect(mocks.query).toHaveBeenCalledWith(
      "SELECT current_database() AS database",
    );
    expect(mocks.setupQueueTopology).toHaveBeenCalledOnce();
    expect(mocks.startImageConsumer).toHaveBeenCalledOnce();
    expect(mocks.query.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.setupQueueTopology.mock.invocationCallOrder[0],
    );
    expect(mocks.setupQueueTopology.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.startImageConsumer.mock.invocationCallOrder[0],
    );
    expect(log).toHaveBeenCalled();
  });

  it("does not start topology or consumption when the database check fails", async () => {
    const error = new Error("database unavailable");
    mocks.query.mockRejectedValue(error);

    await expect(startWorker()).rejects.toBe(error);
    expect(mocks.setupQueueTopology).not.toHaveBeenCalled();
    expect(mocks.startImageConsumer).not.toHaveBeenCalled();
  });
});
