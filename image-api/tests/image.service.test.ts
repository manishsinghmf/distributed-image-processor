import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readFile: vi.fn(),
  createImageJob: vi.fn(),
  uploadObject: vi.fn(),
  deleteObject: vi.fn(),
  removeTempFile: vi.fn(),
  publishImageJob: vi.fn(),
}));

vi.mock("node:fs/promises", () => ({ readFile: mocks.readFile }));
vi.mock("../src/repositories/image.repository.js", () => ({
  createImageJob: mocks.createImageJob,
}));
vi.mock("../src/storage/rustfs.js", () => ({
  uploadObject: mocks.uploadObject,
  deleteObject: mocks.deleteObject,
}));
vi.mock("../src/utils/file.utils.js", () => ({
  removeTempFile: mocks.removeTempFile,
}));
vi.mock("../src/queues/image.queue.js", () => ({
  publishImageJob: mocks.publishImageJob,
}));

import { uploadImage } from "../src/services/image.service.js";

const file = {
  filename: "upload-123.png",
  originalname: "portrait.png",
  mimetype: "image/png",
  size: 128,
  path: "/tmp/upload-123.png",
} as Express.Multer.File;

const job = {
  id: "job-123",
  originalFilename: file.originalname,
  originalRustfsKey: "originals/upload-123.png",
  mimeType: file.mimetype,
  sizeBytes: file.size,
  status: "PENDING",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("uploadImage service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readFile.mockResolvedValue(Buffer.from("image bytes"));
    mocks.uploadObject.mockResolvedValue(undefined);
    mocks.createImageJob.mockResolvedValue(job);
    mocks.publishImageJob.mockResolvedValue(undefined);
    mocks.deleteObject.mockResolvedValue(undefined);
    mocks.removeTempFile.mockResolvedValue(undefined);
  });

  it("stores the original, creates a job, publishes metadata, and removes the temp file", async () => {
    const result = await uploadImage(file);

    expect(result).toBe(job);
    expect(mocks.uploadObject).toHaveBeenCalledWith({
      key: "originals/upload-123.png",
      body: Buffer.from("image bytes"),
      contentType: "image/png",
    });
    expect(mocks.createImageJob).toHaveBeenCalledWith({
      originalFilename: "portrait.png",
      originalRustfsKey: "originals/upload-123.png",
      mimeType: "image/png",
      sizeBytes: 128,
    });
    expect(mocks.publishImageJob).toHaveBeenCalledWith({
      jobId: "job-123",
      originalRustfsKey: "originals/upload-123.png",
      mimeType: "image/png",
      operations: { resize: { width: 800, height: 600 }, grayscale: true },
    });
    expect(mocks.removeTempFile).toHaveBeenCalledWith(file.path);
  });

  it("publishes the requested processing operations", async () => {
    const operations = {
      blur: 2.5,
      edgeDetection: true,
      brightness: 1.2,
      contrast: 0.8,
    };

    await uploadImage(file, operations);

    expect(mocks.publishImageJob).toHaveBeenCalledWith(
      expect.objectContaining({ operations }),
    );
  });

  it("deletes the stored original if job creation fails", async () => {
    const error = new Error("database unavailable");
    mocks.createImageJob.mockRejectedValue(error);

    await expect(uploadImage(file)).rejects.toBe(error);

    expect(mocks.deleteObject).toHaveBeenCalledWith("originals/upload-123.png");
    expect(mocks.publishImageJob).not.toHaveBeenCalled();
    expect(mocks.removeTempFile).toHaveBeenCalledWith(file.path);
  });

  it("deletes the stored original if publishing fails", async () => {
    const error = new Error("broker unavailable");
    mocks.publishImageJob.mockRejectedValue(error);

    await expect(uploadImage(file)).rejects.toBe(error);

    expect(mocks.deleteObject).toHaveBeenCalledWith("originals/upload-123.png");
    expect(mocks.removeTempFile).toHaveBeenCalledWith(file.path);
  });

  it("removes the temporary file if storing the original fails", async () => {
    const error = new Error("storage unavailable");
    mocks.uploadObject.mockRejectedValue(error);

    await expect(uploadImage(file)).rejects.toBe(error);

    expect(mocks.createImageJob).not.toHaveBeenCalled();
    expect(mocks.removeTempFile).toHaveBeenCalledWith(file.path);
  });
});
