# Distributed Image Processing System

A distributed image-processing platform built using Node.js, TypeScript,
RabbitMQ, PostgreSQL, RustFS, and Kubernetes.

## Microservices

- Auth API
- Image API
- Image Processing Worker
- Stats API

## Architecture

The Auth API handles account registration and login, issuing short-lived
signed access tokens and rotating refresh tokens. Image API and Stats API
validate access tokens locally using the shared `packages/auth` module.

The Image API accepts image-processing requests and publishes jobs to
RabbitMQ. Independent worker services consume jobs, process images,
and store results. The Stats API exposes system statistics and metrics.

## Authentication

See [auth-api/README.md](auth-api/README.md) for key setup, database migration,
account creation, and API usage. Business endpoints require a Bearer access
token; any authenticated user can use the image, statistics, and metrics APIs.
Access tokens expire after one hour by default; configure the lifetime with
`ACCESS_TOKEN_TTL_SECONDS` in the Auth API environment.

## Project Structure

- auth-api/
- image-api/
- image-worker/
- stats-api/
- packages/auth/
- infrastructure/
- docs/

## Monorepo Development

The repository uses npm workspaces for the four services and the shared
`@dip/auth` package. Use Node.js 22 (`nvm use` when using nvm) and run commands
from the repository root.

```bash
npm ci                 # install dependencies for all workspaces
npm run lint           # lint all JavaScript and TypeScript
npm run format         # format supported files with Prettier
npm run format:check   # verify formatting without changing files
npm run build          # build every service
npm test               # run every service test suite
npm run check          # format check, lint, build, and test everything
npm run dev            # build and start the full Docker Compose stack
npm run stack:down     # stop the stack; preserve named volumes
```

`npm run dev` is the containerized full-stack workflow; it runs the Compose
services in production mode and remains attached to their logs. Use Ctrl+C to
stop it. For watch-mode development of an individual service, run its existing
`npm run dev` command from that service directory; start the required
dependencies with `docker compose up -d postgres rabbitmq rustfs rustfs-init`
first. Each workspace can also be targeted from the root, for example
`npm run build --workspace=image-worker` or
`npm test --workspace=image-api`.

On first setup, create `.env` from `.env.example`, configure the local
credentials, and provide matching JWT private/public PEM values for the Auth,
Image, and Stats APIs. The Auth API README documents key generation and
configuration. Compose runs database migrations and RustFS bucket setup as
part of its startup dependencies.

## Stats API

The Stats API exposes persistent job statistics and Prometheus metrics. See
[stats-api/README.md](stats-api/README.md) for configuration and run commands.
The combined Swagger UI is available at `http://localhost:4003/docs/`, with its
OpenAPI document at `http://localhost:4003/openapi.json`.

## Docker and Kubernetes

The root `compose.yaml` provides PostgreSQL, RabbitMQ, RustFS, and all four
Node.js services. Copy `.env.example` to `.env`, set the RustFS credentials
and JWT keys there, then run `docker compose up --build`. The `rustfs-init`
one-shot service creates the configured bucket through RustFS's S3-compatible
API using the project's `@aws-sdk/client-s3` dependency. RustFS remains the
storage server. See [Docker and Kubernetes setup](infrastructure/kubernetes/README.md)
for local cluster image builds, secrets, database migrations, and deployment.

GitHub Actions runs build and test checks for each Node.js service and validates
the Docker Compose configuration and service images on pushes and pull requests.

### Swagger UI: “Failed to fetch”

Open the combined Swagger UI from your host browser at
`http://localhost:4003/docs/`. Docker service names such as `auth-api` and
`image-api` resolve only between containers; a browser on your host must use
`http://localhost:4002` for Auth API and `http://localhost:4001` for Image API.
The Compose configuration supplies those browser-facing Swagger URLs. If
Swagger still reports a CORS error, make sure `CORS_ORIGINS` in `.env` includes
`http://localhost:4003` (or use `*` for local development), then recreate the
Auth API with `docker compose up -d --force-recreate auth-api stats-api`.

## Image Processing Options

The Image API accepts processing options as JSON in the multipart `operations`
field. If the field is omitted, it resizes to 800 × 600 and converts the image
to grayscale.

```bash
curl -X POST http://localhost:4002/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"sample-password-123"}'

ACCESS_TOKEN=$(curl -sS -X POST http://localhost:4002/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"sample-password-123"}' \
  | jq -r '.data.accessToken')

curl -X POST http://localhost:4001/api/images \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -F 'image=@/path/to/image.png' \
  -F 'operations={"resize":{"width":640,"height":480},"grayscale":true,"blur":1.5,"edgeDetection":true,"brightness":1.1,"contrast":0.9}'
```

Supported options are `resize` (positive integer width and height), `grayscale`
(boolean), `blur` (Sharp Gaussian blur sigma from 0.3 to 1000), `edgeDetection`
(boolean Laplacian edge filter), and `brightness` and `contrast` (multipliers
from 0 to 2; 1 leaves that adjustment neutral). Invalid JSON or option values
are rejected with HTTP 400.

Retrieve a completed result with:

```bash
curl http://localhost:4001/jobs/JOB_ID/result \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  --output processed-image.png
```

The result endpoint returns the processed image with its original image MIME
type. It returns HTTP 409 while processing is pending or in progress, and for
failed jobs; the job status endpoint includes failure details.
