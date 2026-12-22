import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { processImage } from "../src/services/image.processor.js";

async function makeFlatImage(value: number, width = 16, height = 16) {
  const pixels = Buffer.alloc(width * height * 3, value);
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

async function makeCheckerboard() {
  const width = 16;
  const height = 16;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = (x + y) % 2 === 0 ? 0 : 255;
      const index = (y * width + x) * 3;
      pixels.fill(value, index, index + 3);
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

describe("processImage Sharp operations", () => {
  it("applies Gaussian blur and reduces high-frequency detail", async () => {
    const source = await makeCheckerboard();
    const output = await processImage(source, { blur: 2 });
    const before = await sharp(source).stats();
    const after = await sharp(output).stats();

    expect(after.channels[0].stdev).toBeLessThan(before.channels[0].stdev);
  });

  it("detects image edges with a visible edge response", async () => {
    const width = 9;
    const height = 9;
    const pixels = Buffer.alloc(width * height * 3, 0);
    for (let y = 3; y < 6; y += 1) {
      for (let x = 3; x < 6; x += 1) {
        const index = (y * width + x) * 3;
        pixels.fill(255, index, index + 3);
      }
    }
    const source = await sharp(pixels, {
      raw: { width, height, channels: 3 },
    })
      .png()
      .toBuffer();
    const output = await processImage(source, { edgeDetection: true });
    const raw = await sharp(output).raw().toBuffer();
    const uniqueValues = new Set(raw);

    expect(uniqueValues.size).toBeGreaterThan(1);
  });

  it("increases image brightness", async () => {
    const source = await makeFlatImage(80);
    const output = await processImage(source, { brightness: 1.5 });
    const before = await sharp(source).stats();
    const after = await sharp(output).stats();

    expect(after.channels[0].mean).toBeGreaterThan(
      before.channels[0].mean + 30,
    );
  });

  it("reduces tonal contrast when the contrast multiplier is below one", async () => {
    const width = 16;
    const height = 16;
    const pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i += 1) {
      pixels.fill(i < (width * height) / 2 ? 40 : 216, i * 3, i * 3 + 3);
    }
    const source = await sharp(pixels, {
      raw: { width, height, channels: 3 },
    })
      .png()
      .toBuffer();
    const output = await processImage(source, { contrast: 0.5 });
    const before = await sharp(source).stats();
    const after = await sharp(output).stats();

    expect(after.channels[0].stdev).toBeLessThan(
      before.channels[0].stdev * 0.6,
    );
  });
});
