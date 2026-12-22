import sharp from "sharp";
import type { ImageOperations } from "../types/imageJob.js";

export async function processImage(
  source: Buffer,
  operations: ImageOperations,
): Promise<Buffer> {
  let image = sharp(source);

  if (operations.resize) {
    image = image.resize(operations.resize.width, operations.resize.height, {
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  if (operations.grayscale) {
    image = image.grayscale();
  }

  if (operations.blur !== undefined) {
    image = image.blur(operations.blur);
  }

  if (operations.edgeDetection) {
    image = image.grayscale().convolve({
      width: 3,
      height: 3,
      kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
      scale: 1,
      offset: 128,
    });
  }

  if (
    operations.brightness !== undefined ||
    operations.contrast !== undefined
  ) {
    const brightness = operations.brightness ?? 1;
    const contrast = operations.contrast ?? 1;
    const slope = contrast * brightness;
    const offset = 128 * (1 - contrast) * brightness;
    image = image.linear(slope, offset);
  }

  return image.toBuffer();
}
