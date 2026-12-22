process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  "postgresql://test:test@localhost:5432/image_worker_test";
process.env.RABBITMQ_URL = "amqp://test:test@localhost:5672";
process.env.IMAGE_PROCESSING_QUEUE = "image.processing.test";
process.env.RUSTFS_ENDPOINT = "http://localhost:9000";
process.env.RUSTFS_REGION = "us-east-1";
process.env.RUSTFS_BUCKET = "test-images";
process.env.RUSTFS_ACCESS_KEY = "test-access-key";
process.env.RUSTFS_SECRET_KEY = "test-secret-key";
process.env.WORKER_CONCURRENCY = "2";
process.env.WORKER_PREFETCH = "2";
process.env.MAX_RETRIES = "3";
process.env.RETRY_QUEUE = "image.processing.retry.test";
process.env.DLQ_QUEUE = "image.processing.dlq.test";
process.env.RETRY_DELAY_MS = "30000";
