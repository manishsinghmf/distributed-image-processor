import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { unlink } from "node:fs/promises";
import { createAccessToken } from "@dip/auth";
import { env } from "../src/config/env.js";

const mocks = vi.hoisted(() => ({
  uploadImage: vi.fn(),
  findUnique: vi.fn(),
  downloadObject: vi.fn(),
}));

vi.mock("../src/services/image.service.js", () => ({
  uploadImage: mocks.uploadImage,
}));

vi.mock("../src/config/prisma.js", () => ({
  default: { imageJob: { findUnique: mocks.findUnique } },
}));

vi.mock("../src/storage/rustfs.js", () => ({
  downloadObject: mocks.downloadObject,
}));

import app from "../src/app.js";

const authToken = createAccessToken({
  userId: "user-1",
  privateKey: process.env.JWT_PRIVATE_KEY!,
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
});
const authHeader = { Authorization: `Bearer ${authToken}` };

describe("Image API", () => {
  afterEach(async () => {
    const uploadedFile = mocks.uploadImage.mock.calls[0]?.[0] as
      Express.Multer.File | undefined;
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
    const response = await request(app).post("/api/images").set(authHeader);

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
      .set(authHeader)
      .attach("image", Buffer.from("fake image bytes"), {
        filename: "sample.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        id: "job-123",
        originalFilename: "sample.png",
        status: "PENDING",
      },
    });
    expect(mocks.uploadImage).toHaveBeenCalledOnce();
    expect(mocks.uploadImage).toHaveBeenCalledWith(expect.any(Object), {
      resize: { width: 800, height: 600 },
      grayscale: true,
    });
  });

  it("accepts processing options submitted as multipart JSON", async () => {
    const job = {
      id: "job-with-options",
      originalFilename: "sample.png",
      status: "PENDING",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const operations = {
      resize: { width: 640, height: 480 },
      blur: 2.5,
      edgeDetection: true,
      brightness: 1.2,
      contrast: 0.8,
    };
    mocks.uploadImage.mockResolvedValue(job);

    const response = await request(app)
      .post("/api/images")
      .set(authHeader)
      .field("operations", JSON.stringify(operations))
      .attach("image", Buffer.from("fake image bytes"), {
        filename: "sample.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(201);
    expect(mocks.uploadImage).toHaveBeenCalledWith(
      expect.any(Object),
      operations,
    );
  });

  it("rejects invalid processing options and does not create a job", async () => {
    const response = await request(app)
      .post("/api/images")
      .set(authHeader)
      .field("operations", JSON.stringify({ blur: -2 }))
      .attach("image", Buffer.from("fake image bytes"), {
        filename: "sample.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Invalid processing operations",
    });
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("rejects malformed processing options JSON", async () => {
    const response = await request(app)
      .post("/api/images")
      .set(authHeader)
      .field("operations", "{bad json")
      .attach("image", Buffer.from("fake image bytes"), {
        filename: "sample.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid processing operations");
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("returns a job when the requested ID exists", async () => {
    const job = { id: "job-123", status: "COMPLETED" };
    mocks.findUnique.mockResolvedValue(job);

    const response = await request(app)
      .get("/api/images/job-123")
      .set(authHeader);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: job });
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id: "job-123" } });
  });

  it("allows any authenticated user to access image jobs", async () => {
    const otherUserToken = createAccessToken({
      userId: "user-2",
      privateKey: process.env.JWT_PRIVATE_KEY!,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    mocks.findUnique.mockResolvedValue({
      id: "shared-job",
      status: "COMPLETED",
    });
    const response = await request(app)
      .get("/api/images/shared-job")
      .set("Authorization", `Bearer ${otherUserToken}`);
    expect(response.status).toBe(200);
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: "shared-job" },
    });
  });

  it("returns 404 when the requested job does not exist", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await request(app)
      .get("/api/images/missing-job")
      .set(authHeader);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      message: "Image job not found",
    });
  });

  it("rejects a blank job ID", async () => {
    const response = await request(app).get("/api/images/%20").set(authHeader);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Invalid image job ID",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("returns processed image bytes for a completed job", async () => {
    const image = Buffer.from([137, 80, 78, 71]);
    mocks.findUnique.mockResolvedValue({
      id: "job-123",
      status: "COMPLETED",
      mimeType: "image/png",
      originalFilename: "sample.png",
      processedRustfsKey: "processed/job-123",
    });
    mocks.downloadObject.mockResolvedValue(image);

    const response = await request(app)
      .get("/jobs/job-123/result")
      .set(authHeader);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/image\/png/);
    expect(Buffer.isBuffer(response.body)).toBe(true);
    expect(response.body).toEqual(image);
    expect(mocks.downloadObject).toHaveBeenCalledWith("processed/job-123");
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id: "job-123" } });
  });

  it("returns 404 when the result job does not exist", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await request(app)
      .get("/jobs/missing-job/result")
      .set(authHeader);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      message: "Image job not found",
    });
    expect(mocks.downloadObject).not.toHaveBeenCalled();
  });

  it.each(["PENDING", "PROCESSING", "FAILED"])(
    "returns 409 when the job status is %s",
    async (status) => {
      mocks.findUnique.mockResolvedValue({
        id: "job-123",
        status,
        processedRustfsKey: null,
      });

      const response = await request(app)
        .get("/jobs/job-123/result")
        .set(authHeader);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        success: false,
        message: "Image result is not available",
        data: { status },
      });
      expect(mocks.downloadObject).not.toHaveBeenCalled();
    },
  );

  it("returns 409 if a completed job has no result key", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "job-123",
      status: "COMPLETED",
      processedRustfsKey: null,
    });

    const response = await request(app)
      .get("/jobs/job-123/result")
      .set(authHeader);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe("Image result is not available");
    expect(mocks.downloadObject).not.toHaveBeenCalled();
  });

  it("rejects a blank result job ID", async () => {
    const response = await request(app).get("/jobs/%20/result").set(authHeader);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid image job ID");
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("requires a valid access token for image operations", async () => {
    const upload = await request(app).post("/api/images");
    const status = await request(app).get("/api/images/job-123");
    const result = await request(app).get("/jobs/job-123/result");
    expect(upload.status).toBe(401);
    expect(status.status).toBe(401);
    expect(result.status).toBe(401);
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
