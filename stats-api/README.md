# Stats API

The Stats API reads persistent job counts and processing durations from
PostgreSQL and reads the ready message count and consumer count from RabbitMQ.

## Configuration

Copy `.env.example` to `.env` and point `DATABASE_URL` and `RABBITMQ_URL` at the
same PostgreSQL database and RabbitMQ broker used by the Image API and worker.
Set `IMAGE_API_BASE_URL` to the Image API origin if it is not available at
`http://localhost:4001`. The Stats API creates the durable processing queue if
it does not exist.
Set `AUTH_API_BASE_URL` to the Auth API origin for Swagger's auth operations,
and configure the matching JWT public key, issuer, and audience. `/stats`
requires a valid Bearer token. `/metrics` is an internal scrape endpoint; in
Kubernetes it is reachable through the ClusterIP-only `stats-api` Service.
`/health` and the docs remain public.
When using the combined Swagger UI from a host browser, set
`AUTH_API_BASE_URL=http://localhost:4002` and `IMAGE_API_BASE_URL=http://localhost:4001`.
Docker-only names such as `auth-api` resolve inside the Compose network, not in
the user's browser. Auth API's `CORS_ORIGINS` must allow the docs origin, usually
`http://localhost:4003`.

## Run

```bash
npm install
npm run dev
```

The default port is `4003`.

## Endpoints

- `GET /docs/` serves one Swagger UI with Image API and Stats API endpoints;
  `GET /openapi.json` serves the combined OpenAPI document.
- `GET /stats` returns job totals, pending/processing/completed/failed counts,
  average processing duration in seconds, queue depth, and active consumers.
- `GET /metrics` returns Prometheus text metrics for job totals, processing
  duration, queue depth, and active consumers.
- `GET /health` reports service health.

Run `npm test` for tests or `npm run test:coverage` to enforce the 71% minimum
coverage thresholds.
