import { generateKeyPairSync } from "node:crypto";

process.env.NODE_ENV = "test";
process.env.PORT = "4001";
process.env.DATABASE_URL =
  "postgresql://test:test@localhost:5432/image_api_test";
process.env.RUSTFS_ENDPOINT = "http://localhost:9000";
process.env.RUSTFS_REGION = "us-east-1";
process.env.RUSTFS_BUCKET = "test-images";
process.env.RUSTFS_ACCESS_KEY = "test-access-key";
process.env.RUSTFS_SECRET_KEY = "test-secret-key";
process.env.RABBITMQ_USER = "test";
process.env.RABBITMQ_PASSWORD = "test";
process.env.RABBITMQ_URL = "amqp://test:test@localhost:5672";
process.env.IMAGE_PROCESSING_QUEUE = "image.processing.test";
process.env.JWT_ISSUER = "dip-auth-test";
process.env.JWT_AUDIENCE = "dip-api-test";
const authKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.JWT_PRIVATE_KEY = authKeys.privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();
process.env.JWT_PUBLIC_KEY = authKeys.publicKey
  .export({ type: "spki", format: "pem" })
  .toString();
