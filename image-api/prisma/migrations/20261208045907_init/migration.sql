-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "image_jobs" (
    "id" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "originalRustfsKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "processedRustfsKey" TEXT,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "image_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "image_jobs_originalRustfsKey_key" ON "image_jobs"("originalRustfsKey");

-- CreateIndex
CREATE UNIQUE INDEX "image_jobs_processedRustfsKey_key" ON "image_jobs"("processedRustfsKey");

-- CreateIndex
CREATE INDEX "image_jobs_status_createdAt_idx" ON "image_jobs"("status", "createdAt");
