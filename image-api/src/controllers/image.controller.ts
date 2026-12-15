
import type { Request, Response, NextFunction } from "express";

import { uploadImage as uploadImageService } from "../services/image.service.js";
import prisma from "../config/prisma.js";
import { removeTempFile } from "../utils/file.utils.js";
import { parseImageOperations } from "../types/imageOperations.js";
import { downloadObject } from "../storage/rustfs.js";

export async function uploadImage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Image file is required",
      });
    }

    let operations;
    try {
      operations = parseImageOperations(req.body?.operations);
    } catch {
      await removeTempFile(req.file.path);
      return res.status(400).json({
        success: false,
        message: "Invalid processing operations",
      });
    }

    const imageJob = await uploadImageService(req.file, operations);

    return res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: {
        id: imageJob.id,
        originalFilename: imageJob.originalFilename,
        status: imageJob.status,
        createdAt: imageJob.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getImageJob(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { id } = req.params;
    if (typeof id !== "string" || !id.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid image job ID",
      });
    }
    const imageJob = await prisma.imageJob.findUnique({
      where: { id },
    });

    if (!imageJob) {
      return res.status(404).json({
        success: false,
        message: "Image job not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: imageJob,
    });
  } catch (error) {
    next(error);
  }
}

export async function getImageJobResult(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = req.params;
    if (typeof id !== "string" || !id.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid image job ID",
      });
    }

    const imageJob = await prisma.imageJob.findUnique({
      where: { id },
    });

    if (!imageJob) {
      return res.status(404).json({
        success: false,
        message: "Image job not found",
      });
    }

    if (imageJob.status !== "COMPLETED" || !imageJob.processedRustfsKey) {
      return res.status(409).json({
        success: false,
        message: "Image result is not available",
        data: {
          status: imageJob.status,
        },
      });
    }

    const processedImage = await downloadObject(imageJob.processedRustfsKey);

    return res
      .status(200)
      .type(imageJob.mimeType)
      .send(processedImage);
  } catch (error) {
    next(error);
  }
}
