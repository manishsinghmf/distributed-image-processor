
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { env } from "../config/env.js";

export const rustfsClient = new S3Client({
  endpoint: env.RUSTFS_ENDPOINT,
  region: env.RUSTFS_REGION,
  credentials: {
    accessKeyId: env.RUSTFS_ACCESS_KEY,
    secretAccessKey: env.RUSTFS_SECRET_KEY,
  },
  forcePathStyle: true,
});

export async function uploadObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  await rustfsClient.send(
    new PutObjectCommand({
      Bucket: env.RUSTFS_BUCKET,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    }),
  );
}

export async function deleteObject(key: string) {
  await rustfsClient.send(
    new DeleteObjectCommand({
      Bucket: env.RUSTFS_BUCKET,
      Key: key,
    }),
  );
}
