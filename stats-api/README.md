# Stats API

The Stats API reads persistent job counts and processing durations from
PostgreSQL and reads the ready message count and consumer count from RabbitMQ.

## Configuration

Copy `.env.example` to `.env` and point `DATABASE_URL` and `RABBITMQ_URL` at the
same PostgreSQL database and RabbitMQ broker used by the Image API and worker.
The Stats API creates the durable processing queue if it does not exist.

## Run

```bash
npm install
npm run dev
```

The default port is `4003`.

## Endpoints

- `GET /stats` returns job totals, pending/processing/completed/failed counts,
  average processing duration in seconds, queue depth, and active consumers.
- `GET /metrics` returns Prometheus text metrics for job totals, processing
  duration, queue depth, and active consumers.
- `GET /health` reports service health.

Run `npm test` for tests or `npm run test:coverage` to enforce the 71% minimum
coverage thresholds.
