process.env.NODE_ENV = "test";
process.env.PORT = "4003";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/image_stats_test";
process.env.RABBITMQ_URL = "amqp://test:test@localhost:5672";
process.env.IMAGE_PROCESSING_QUEUE = "image.processing.test";
