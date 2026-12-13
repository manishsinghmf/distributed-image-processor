
import "dotenv/config";

import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";

const client = new S3Client({
  endpoint: process.env.RUSTFS_ENDPOINT,
  region: process.env.RUSTFS_REGION,
  credentials: {
    accessKeyId: process.env.RUSTFS_ACCESS_KEY,
    secretAccessKey: process.env.RUSTFS_SECRET_KEY,
  },
  forcePathStyle: true,
});

const bucket = process.env.RUSTFS_BUCKET;
const key = `test/${randomUUID()}.png`;

try {
  const image = await readFile("./test/abc.png");

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: image,
      ContentType: "image/png",
    }),
  );

  console.log("Upload successful!");
  console.log("Object key:", key);

  const result = await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  console.log("Object exists in RustFS!");
  console.log("Content length:", result.ContentLength);
} catch (error) {
  console.error("RustFS test failed:", error.message);
  process.exitCode = 1;
} finally {
  client.destroy();
}
