
import { readFile } from "node:fs/promises";

import { createImageJob } from "../repositories/image.repository.js";
import { uploadObject, deleteObject } from "../storage/rustfs.js";
import { removeTempFile } from "../utils/file.utils.js";
import { publishImageJob } from "../queues/image.queue.js";
import {
  defaultImageOperations,
  type ImageOperations,
} from "../types/imageOperations.js";

export async function uploadImage(
  file: Express.Multer.File,
  operations: ImageOperations = defaultImageOperations,
) {
  const originalRustfsKey = `originals/${file.filename}`;

  try {
    const imageBuffer = await readFile(file.path);

    await uploadObject({
      key: originalRustfsKey,
      body: imageBuffer,
      contentType: file.mimetype,
    });

    try {
      const job = await createImageJob({
        originalFilename: file.originalname,
        originalRustfsKey,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      });

      await publishImageJob({
        jobId: job.id,
        originalRustfsKey: job.originalRustfsKey,
        mimeType: job.mimeType,
        operations,
      });

      return job;
    } catch (databaseError) {
      await deleteObject(originalRustfsKey).catch((cleanupError) => {
        console.error(
          "Failed to clean up RustFS object:",
          cleanupError,
        );
      });

      throw databaseError;
    }
  } finally {
    await removeTempFile(file.path);
  }
}
