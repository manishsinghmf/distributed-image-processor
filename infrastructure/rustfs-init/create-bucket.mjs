import {
  CreateBucketCommand,
  HeadBucketCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const {
  RUSTFS_ENDPOINT,
  RUSTFS_REGION,
  RUSTFS_BUCKET,
  RUSTFS_ACCESS_KEY,
  RUSTFS_SECRET_KEY,
} = process.env;
const client = new S3Client({
  endpoint: RUSTFS_ENDPOINT,
  region: RUSTFS_REGION,
  credentials: {
    accessKeyId: RUSTFS_ACCESS_KEY,
    secretAccessKey: RUSTFS_SECRET_KEY,
  },
  forcePathStyle: true,
});

for (let attempt = 1; attempt <= 30; attempt += 1) {
  try {
    await client.send(new HeadBucketCommand({ Bucket: RUSTFS_BUCKET }));
    console.log(`RustFS bucket '${RUSTFS_BUCKET}' already exists.`);
    process.exit(0);
  } catch (error) {
    if (
      error.$metadata?.httpStatusCode === 404 ||
      error.name === "NotFound" ||
      error.name === "NoSuchBucket"
    ) {
      try {
        await client.send(new CreateBucketCommand({ Bucket: RUSTFS_BUCKET }));
        console.log(`Created RustFS bucket '${RUSTFS_BUCKET}'.`);
        process.exit(0);
      } catch (createError) {
        if (
          createError.name === "BucketAlreadyExists" ||
          createError.name === "BucketAlreadyOwnedByYou"
        ) {
          console.log(`RustFS bucket '${RUSTFS_BUCKET}' already exists.`);
          process.exit(0);
        }
        if (attempt === 30) throw createError;
      }
    } else if (attempt === 30) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
