ALTER TABLE "image_jobs" ADD COLUMN "ownerUserId" TEXT;
CREATE INDEX "image_jobs_ownerUserId_createdAt_idx" ON "image_jobs"("ownerUserId", "createdAt");
