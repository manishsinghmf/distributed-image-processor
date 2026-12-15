
import { z } from "zod";

export const imageOperationsSchema = z
  .object({
    resize: z
      .object({
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      })
      .optional(),
    grayscale: z.boolean().optional(),
    blur: z.number().min(0.3).max(1000).optional(),
    edgeDetection: z.boolean().optional(),
    brightness: z.number().min(0).max(2).optional(),
    contrast: z.number().min(0).max(2).optional(),
  })
  .strict();

export const imageProcessingMessageSchema = z
  .object({
    jobId: z.string().min(1),
    originalRustfsKey: z.string().min(1),
    mimeType: z.string().min(1),
    operations: imageOperationsSchema,
  })
  .strict();

export type ImageProcessingMessage = z.infer<
  typeof imageProcessingMessageSchema
>;
export type ImageOperations = ImageProcessingMessage["operations"];
