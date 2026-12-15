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

export type ImageOperations = z.infer<typeof imageOperationsSchema>;

export const defaultImageOperations: ImageOperations = {
  resize: { width: 800, height: 600 },
  grayscale: true,
};

export function parseImageOperations(value: unknown): ImageOperations {
  if (value === undefined || value === "") {
    return defaultImageOperations;
  }

  const input = typeof value === "string" ? JSON.parse(value) : value;
  return imageOperationsSchema.parse(input);
}
