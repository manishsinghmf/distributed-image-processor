import { env } from "./config/env.js";

const imageApiServer = { url: env.IMAGE_API_BASE_URL };
const authApiServer = { url: env.AUTH_API_BASE_URL };
const statsApiServer = { url: "/" };
const bearerSecurity = [{ BearerAuth: [] }];

const errorResponse = (description: string) => ({ description });

const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Distributed Image Processor API",
    version: "1.0.0",
    description:
      "Combined API reference for image processing and system statistics.",
  },
  servers: [statsApiServer],
  components: {
    securitySchemes: {
      BearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  tags: [
    { name: "Authentication", description: "User accounts and tokens" },
    { name: "Images", description: "Image uploads and processing jobs" },
    { name: "Jobs", description: "Processed image results" },
    { name: "Statistics", description: "Job and queue statistics" },
    { name: "Metrics", description: "Prometheus metrics" },
    { name: "Health", description: "Service health checks" },
  ],
  paths: {
    "/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register a user account",
        servers: [authApiServer],
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Account created" },
          "400": errorResponse("Invalid credentials input."),
          "409": errorResponse("Email is already registered."),
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in and obtain access and refresh tokens",
        servers: [authApiServer],
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Tokens and user profile" },
          "401": errorResponse("Invalid email or password."),
          "400": errorResponse("Invalid credentials input."),
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Authentication"],
        summary: "Rotate a refresh token",
        servers: [authApiServer],
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: { refreshToken: { type: "string" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "Rotated access and refresh tokens" },
          "401": errorResponse(
            "Refresh token is invalid, expired, or already used.",
          ),
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Revoke a refresh token",
        servers: [authApiServer],
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: { refreshToken: { type: "string" } },
              },
            },
          },
        },
        responses: { "204": { description: "Refresh token revoked" } },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the current account",
        servers: [authApiServer],
        security: bearerSecurity,
        responses: {
          "200": { description: "Authenticated user profile" },
          "401": errorResponse("Authentication required."),
        },
      },
    },
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Check service health",
        description: "Choose an API server to check that service's health.",
        servers: [imageApiServer, statsApiServer, authApiServer],
        responses: {
          "200": {
            description: "The selected service is running",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { message: { type: "string" } },
                },
              },
            },
          },
        },
      },
    },
    "/api/images": {
      post: {
        tags: ["Images"],
        summary: "Upload an image and queue it for processing",
        servers: [imageApiServer],
        security: bearerSecurity,
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["image"],
                properties: {
                  image: { type: "string", format: "binary" },
                  operations: {
                    type: "string",
                    description: "Optional JSON image-processing options.",
                    example:
                      '{"resize":{"width":640,"height":480},"grayscale":true,"blur":1.5}',
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Image uploaded and processing job queued",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    message: { type: "string" },
                    data: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        originalFilename: { type: "string" },
                        status: { type: "string" },
                        createdAt: { type: "string", format: "date-time" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse("The image or processing options are invalid."),
          "500": errorResponse("Image upload failed."),
        },
      },
    },
    "/api/images/{id}": {
      get: {
        tags: ["Images"],
        summary: "Get image processing job status",
        servers: [imageApiServer],
        security: bearerSecurity,
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Image job details",
            content: { "application/json": { schema: { type: "object" } } },
          },
          "400": errorResponse("The job ID is invalid."),
          "404": errorResponse("Image job not found."),
          "500": errorResponse("The job could not be retrieved."),
        },
      },
    },
    "/jobs/{id}/result": {
      get: {
        tags: ["Jobs"],
        summary: "Download the processed image",
        servers: [imageApiServer],
        security: bearerSecurity,
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Processed image bytes",
            content: {
              "image/*": { schema: { type: "string", format: "binary" } },
            },
          },
          "400": errorResponse("The job ID is invalid."),
          "404": errorResponse("Image job not found."),
          "409": errorResponse("The image result is not available yet."),
          "500": errorResponse("The image result could not be retrieved."),
        },
      },
    },
    "/stats": {
      get: {
        tags: ["Statistics"],
        summary: "Get job and queue statistics",
        security: bearerSecurity,
        responses: {
          "200": {
            description: "Current job and queue statistics",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    data: {
                      type: "object",
                      properties: {
                        totalJobs: { type: "integer" },
                        completedJobs: { type: "integer" },
                        failedJobs: { type: "integer" },
                        pendingJobs: { type: "integer" },
                        processingJobs: { type: "integer" },
                        averageProcessingTimeSeconds: { type: "number" },
                        processingDurationCount: { type: "integer" },
                        processingDurationSumSeconds: { type: "number" },
                        rabbitmqQueueDepth: { type: "integer" },
                        rabbitmqConsumers: { type: "integer" },
                      },
                    },
                  },
                },
              },
            },
          },
          "503": errorResponse("PostgreSQL or RabbitMQ is unavailable."),
        },
      },
    },
    "/metrics": {
      get: {
        tags: ["Metrics"],
        summary: "Scrape Prometheus metrics",
        security: [],
        responses: {
          "200": {
            description: "Prometheus text exposition metrics",
            content: { "text/plain": { schema: { type: "string" } } },
          },
          "503": errorResponse("PostgreSQL or RabbitMQ is unavailable."),
        },
      },
    },
  },
};

export default openApiDocument;
