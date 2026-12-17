# Distributed Image Processing System

A distributed image-processing platform built using Node.js, TypeScript,
RabbitMQ, PostgreSQL, RustFS, and Kubernetes.

## Microservices

- Image API
- Image Processing Worker
- Stats API

## Architecture

The Image API accepts image-processing requests and publishes jobs to
RabbitMQ. Independent worker services consume jobs, process images,
and store results. The Stats API exposes system statistics and metrics.

## Project Structure

- image-api/
- image-worker/
- stats-api/
- infrastructure/
- docs/

## Stats API

The Stats API exposes persistent job statistics and Prometheus metrics. See
[stats-api/README.md](stats-api/README.md) for configuration and run commands.
The combined Swagger UI is available at `http://localhost:4003/docs/`, with its
OpenAPI document at `http://localhost:4003/openapi.json`.

## Image Processing Options

The Image API accepts processing options as JSON in the multipart `operations`
field. If the field is omitted, it resizes to 800 × 600 and converts the image
to grayscale.

```bash
curl -X POST http://localhost:4001/api/images \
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
curl http://localhost:4001/jobs/JOB_ID/result --output processed-image.png
```

The result endpoint returns the processed image with its original image MIME
type. It returns HTTP 409 while processing is pending or in progress, and for
failed jobs; the job status endpoint includes failure details.
