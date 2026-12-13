
import prisma from "../config/prisma.js";

export async function createImageJob(data: {
  originalFilename: string;
  originalRustfsKey: string;
  mimeType: string;
  sizeBytes: number;
}) {
  return prisma.imageJob.create({
    data,
    select: {
      id: true,
      originalFilename: true,
      originalRustfsKey: true,
      mimeType: true,
      sizeBytes: true,
      status: true,
      createdAt: true,
    },
  });
}

export async function findImageJobById(id: string) {
  return prisma.imageJob.findUnique({
    where: { id },
  });
}
