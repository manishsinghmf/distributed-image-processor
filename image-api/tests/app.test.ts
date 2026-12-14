import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { unlink } from "node:fs/promises";

const mocks = vi.hoisted(() => ({
  uploadImage: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("../src/services/image.service.js", () => ({
  uploadImage: mocks.uploadImage,
}));

vi.mock("../src/config/prisma.js", () => ({
  default: { imageJob: { findUnique: mocks.findUnique } },
}));

import app from "../src/app.js";

describe("Image API", () => {
  afterEach(async () => {
    const uploadedFile = mocks.uploadImage.mock.calls[0]?.[0] as
      | Express.Multer.File
      | undefined;
    if (uploadedFile?.path) {
      await unlink(uploadedFile.path).catch(() => undefined);
    }
    vi.clearAllMocks();
  });

  it("reports that the API is healthy", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Image API is running" });
  });

  it("rejects an upload when no image is attached", async () => {
    const response = await request(app).post("/api/images");

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Image file is required",
    });
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("accepts an image and returns the created job", async () => {
    const job = {
      id: "job-123",
      originalFilename: "sample.png",
      status: "PENDING",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    mocks.uploadImage.mockResolvedValue(job);

    const response = await request(app)
      .post("/api/images")
      .attach("image", Buffer.from("fake image bytes"), {
        filename: "sample.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      data: { id: "job-123", originalFilename: "sample.png", status: "PENDING" },
    });
    expect(mocks.uploadImage).toHaveBeenCalledOnce();
  });

  it("returns a job when the requested ID exists", async () => {
    const job = { id: "job-123", status: "COMPLETED" };
    mocks.findUnique.mockResolvedValue(job);

    const response = await request(app).get("/api/images/job-123");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: job });
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id: "job-123" } });
  });

  it("returns 404 when the requested job does not exist", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await request(app).get("/api/images/missing-job");

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      message: "Image job not found",
    });
  });

  it("rejects a blank job ID", async () => {
    const response = await request(app).get("/api/images/%20");

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Invalid image job ID",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
