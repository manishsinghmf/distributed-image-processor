# Auth API

Central account and token service for the Distributed Image Processor. It owns
the `auth_users` and `auth_refresh_sessions` tables in the existing PostgreSQL
database. Other services validate signed access tokens locally and never read
the Auth API tables.

## Configure and run

Copy `.env.example` to `.env`. Set `CORS_ORIGINS` to the comma-separated
browser origins that may call Auth API (the local combined Swagger UI uses
`http://localhost:4003`). Generate an RSA key pair:

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jwt-private.pem
openssl rsa -pubout -in jwt-private.pem -out jwt-public.pem
```

Set `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY` in `auth-api/.env` to the PEM contents.
Set `JWT_PUBLIC_KEY`, `JWT_ISSUER`, and `JWT_AUDIENCE` to matching values in
`image-api/.env` and `stats-api/.env`. Keep the private key only in Auth API
secrets; distribute the public key to API services. Use a secret manager for
deployed environments.

Apply the Auth schema to the shared database, then start the Auth API:

```bash
cd auth-api
npm install
npm run db:migrate
npm run dev
```

In `image-api/`, run `npx prisma migrate deploy` after setting its matching
`DATABASE_URL`. The migrations remove the job owner field so all authenticated
users can access all image jobs.

## Endpoints

- `POST /auth/register` — create an account with `{ "email", "password" }`.
- `POST /auth/login` — validate credentials and return an access token and
  refresh token.
- `POST /auth/refresh` — rotate a refresh token; reused or expired tokens fail.
- `POST /auth/logout` — revoke a refresh token.
- `GET /auth/me` — return the authenticated user; requires a Bearer access token.
- `GET /health` — public service health check.

Example login flow (register once, then use the token with protected APIs):

```bash
curl -X POST http://localhost:4002/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"sample-password-123"}'

curl -X POST http://localhost:4002/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@example.com","password":"sample-password-123"}'
```

Passwords are stored as scrypt hashes. Access tokens expire after the configured
`ACCESS_TOKEN_TTL_SECONDS` value (3600 seconds by default); set that variable to
another positive integer number of seconds to change the lifetime.
refresh tokens expire after 7 days, are stored only as SHA-256 hashes, and are
rotated on use.

## Tests

```bash
npm test
npm run test:coverage
npm run build
```
