#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
env_file="$repo_root/.env"
namespace="dip"

if [[ ! -f "$env_file" ]]; then
  echo "Missing $env_file. Copy .env.example to .env and set local values." >&2
  exit 1
fi

# .env is a trusted, local shell-style file and is ignored by Git.
set -a
# shellcheck disable=SC1090
source "$env_file"
set +a

required=(POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD RABBITMQ_USER RABBITMQ_PASSWORD RUSTFS_ACCESS_KEY RUSTFS_SECRET_KEY)
for key in "${required[@]}"; do
  if [[ -z "${!key:-}" ]]; then
    echo "Set $key in .env before deploying." >&2
    exit 1
  fi
done

JWT_ISSUER="${JWT_ISSUER:-distributed-image-processor-auth}"
JWT_AUDIENCE="${JWT_AUDIENCE:-distributed-image-processor-api}"
IMAGE_PROCESSING_QUEUE="${IMAGE_PROCESSING_QUEUE:-image.processing}"
RUSTFS_REGION="${RUSTFS_REGION:-us-east-1}"
RUSTFS_BUCKET="${RUSTFS_BUCKET:-images}"
CORS_ORIGINS="${CORS_ORIGINS:-*}"
ACCESS_TOKEN_TTL_SECONDS="${ACCESS_TOKEN_TTL_SECONDS:-3600}"
WORKER_CONCURRENCY="${WORKER_CONCURRENCY:-2}"
WORKER_PREFETCH="${WORKER_PREFETCH:-2}"
MAX_RETRIES="${MAX_RETRIES:-3}"
RETRY_QUEUE="${RETRY_QUEUE:-image.processing.retry}"
DLQ_QUEUE="${DLQ_QUEUE:-image.processing.dlq}"
RETRY_DELAY_MS="${RETRY_DELAY_MS:-30000}"

for key in JWT_ISSUER JWT_AUDIENCE IMAGE_PROCESSING_QUEUE RUSTFS_REGION RUSTFS_BUCKET CORS_ORIGINS ACCESS_TOKEN_TTL_SECONDS WORKER_CONCURRENCY WORKER_PREFETCH MAX_RETRIES RETRY_QUEUE DLQ_QUEUE RETRY_DELAY_MS; do
  if [[ "${!key}" == *$'\n'* || "${!key}" == *$'\r'* ]]; then
    echo "$key must be a single-line value in .env." >&2
    exit 1
  fi
done

private_key="$repo_root/auth-api/jwt-private.pem"
public_key="$repo_root/auth-api/jwt-public.pem"
for file in "$private_key" "$public_key"; do
  if [[ ! -s "$file" ]]; then
    echo "Missing JWT key file: $file" >&2
    exit 1
  fi
done

kubectl cluster-info >/dev/null

# PostgreSQL only reads POSTGRES_DB/USER when its data directory is initialized.
# Refuse to point an existing PVC at another identity or reset any stored data.
if kubectl -n "$namespace" get pvc postgres-data >/dev/null 2>&1; then
  if ! kubectl -n "$namespace" get deployment postgres >/dev/null 2>&1; then
    echo "PVC postgres-data exists but the PostgreSQL deployment is absent." >&2
    echo "Inspect the stored database before applying new POSTGRES_DB/POSTGRES_USER values." >&2
    exit 1
  fi
  current_db_identity="$(kubectl -n "$namespace" exec deployment/postgres -- sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atqc "SELECT current_user || chr(9) || current_database()"')"
  expected_db_identity="${POSTGRES_USER}"$'\t'"${POSTGRES_DB}"
  if [[ "$current_db_identity" != "$expected_db_identity" ]]; then
    echo "Existing PostgreSQL identity does not match POSTGRES_USER/POSTGRES_DB in .env." >&2
    echo "Current deployment identity: ${current_db_identity//$'\t'/ /}" >&2
    echo "Configured identity: $POSTGRES_USER / $POSTGRES_DB" >&2
    echo "Reconcile the database deliberately; this helper will not reset PVC data." >&2
    exit 1
  fi
fi

# Refuse implicit credential rotation for services whose users/data live on
# persistent volumes. The comparison stays local and never prints secret data.
assert_existing_secret_matches() {
  local secret_key="$1" env_key="$2" encoded
  if ! kubectl -n "$namespace" get secret dip-secrets >/dev/null 2>&1; then
    return 0
  fi
  encoded="$(kubectl -n "$namespace" get secret dip-secrets -o "jsonpath={.data.${secret_key}}" 2>/dev/null || true)"
  if [[ -z "$encoded" ]]; then
    return 0
  fi
  if ! printf '%s' "$encoded" | base64 --decode 2>/dev/null | cmp -s - <(printf '%s' "${!env_key}"); then
    echo "Existing Secret value for $secret_key differs from $env_file ($env_key)." >&2
    echo "Rotate the persistent service credential explicitly before deploying." >&2
    exit 1
  fi
}
assert_existing_secret_matches POSTGRES_PASSWORD POSTGRES_PASSWORD
assert_existing_secret_matches RABBITMQ_USER RABBITMQ_USER
assert_existing_secret_matches RABBITMQ_PASSWORD RABBITMQ_PASSWORD
assert_existing_secret_matches RUSTFS_ACCESS_KEY RUSTFS_ACCESS_KEY
assert_existing_secret_matches RUSTFS_SECRET_KEY RUSTFS_SECRET_KEY

umask 077
secret_dir="$(mktemp -d)"
trap 'rm -rf "$secret_dir"' EXIT
secret_manifest="$secret_dir/dip-secret.yaml"

export POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD RABBITMQ_USER RABBITMQ_PASSWORD
node - "$secret_manifest" "$private_key" "$public_key" <<'NODE'
const fs = require("node:fs");
const target = process.argv[2];
const privateKeyPath = process.argv[3];
const publicKeyPath = process.argv[4];
const env = process.env;
const rfc3986 = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const entries = {
  DATABASE_URL: `postgresql://${rfc3986(env.POSTGRES_USER)}:${rfc3986(env.POSTGRES_PASSWORD)}@postgres:5432/${rfc3986(env.POSTGRES_DB)}`,
  RABBITMQ_URL: `amqp://${rfc3986(env.RABBITMQ_USER)}:${rfc3986(env.RABBITMQ_PASSWORD)}@rabbitmq:5672`,
  POSTGRES_PASSWORD: env.POSTGRES_PASSWORD,
  RABBITMQ_USER: env.RABBITMQ_USER,
  RABBITMQ_PASSWORD: env.RABBITMQ_PASSWORD,
  RUSTFS_ACCESS_KEY: env.RUSTFS_ACCESS_KEY,
  RUSTFS_SECRET_KEY: env.RUSTFS_SECRET_KEY,
  JWT_PRIVATE_KEY: fs.readFileSync(privateKeyPath),
  JWT_PUBLIC_KEY: fs.readFileSync(publicKeyPath),
};
for (const [key, value] of Object.entries(entries)) {
  if (!value || (typeof value === "string" && /[\r\n]/.test(value))) {
    throw new Error(`${key} must be set${typeof value === "string" ? " and single-line" : ""}`);
  }
}
const data = Object.entries(entries)
  .map(([key, value]) => `  ${key}: ${Buffer.from(value).toString("base64")}`)
  .join("\n");
const manifest = [
  "apiVersion: v1",
  "kind: Secret",
  "metadata:",
  "  name: dip-secrets",
  "  namespace: dip",
  "type: Opaque",
  "data:",
  data,
  "",
].join("\n");
fs.writeFileSync(target, manifest, { mode: 0o600 });
NODE

kubectl apply -f "$repo_root/infrastructure/kubernetes/namespace.yaml"
kubectl create configmap dip-config -n "$namespace" \
  --from-literal=POSTGRES_DB="$POSTGRES_DB" \
  --from-literal=POSTGRES_USER="$POSTGRES_USER" \
  --from-literal=IMAGE_PROCESSING_QUEUE="$IMAGE_PROCESSING_QUEUE" \
  --from-literal=RUSTFS_REGION="$RUSTFS_REGION" \
  --from-literal=RUSTFS_BUCKET="$RUSTFS_BUCKET" \
  --from-literal=JWT_ISSUER="$JWT_ISSUER" \
  --from-literal=JWT_AUDIENCE="$JWT_AUDIENCE" \
  --from-literal=CORS_ORIGINS="$CORS_ORIGINS" \
  --from-literal=ACCESS_TOKEN_TTL_SECONDS="$ACCESS_TOKEN_TTL_SECONDS" \
  --from-literal=WORKER_CONCURRENCY="$WORKER_CONCURRENCY" \
  --from-literal=WORKER_PREFETCH="$WORKER_PREFETCH" \
  --from-literal=MAX_RETRIES="$MAX_RETRIES" \
  --from-literal=RETRY_QUEUE="$RETRY_QUEUE" \
  --from-literal=DLQ_QUEUE="$DLQ_QUEUE" \
  --from-literal=RETRY_DELAY_MS="$RETRY_DELAY_MS" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl apply -f "$secret_manifest"

kubectl apply -f "$repo_root/infrastructure/kubernetes/platform.yaml"
kubectl -n "$namespace" rollout status deployment/postgres --timeout=180s
kubectl -n "$namespace" rollout status deployment/rabbitmq --timeout=180s
kubectl -n "$namespace" rollout status deployment/rustfs --timeout=180s

# Jobs have immutable pod templates. Recreate these idempotent setup/migration
# jobs so they consume the ConfigMap/Secret generated above. Prisma must run
# before the Auth migration because both services share one database.
kubectl -n "$namespace" delete job rustfs-init auth-migrate image-migrate --ignore-not-found --wait=true
kubectl apply -f "$repo_root/infrastructure/kubernetes/storage-init.yaml"
kubectl -n "$namespace" wait --for=condition=complete job/rustfs-init --timeout=180s
kubectl apply -f "$repo_root/infrastructure/kubernetes/image-migrate.yaml"
kubectl -n "$namespace" wait --for=condition=complete job/image-migrate --timeout=180s
kubectl apply -f "$repo_root/infrastructure/kubernetes/auth-migrate.yaml"
kubectl -n "$namespace" wait --for=condition=complete job/auth-migrate --timeout=180s
kubectl apply -f "$repo_root/infrastructure/kubernetes/apps.yaml"
kubectl -n "$namespace" rollout restart deployment/auth-api deployment/image-api deployment/image-worker deployment/stats-api
for deployment in auth-api image-api image-worker stats-api; do
  kubectl -n "$namespace" rollout status "deployment/$deployment" --timeout=180s
done

if kubectl get apiservice v1beta1.metrics.k8s.io >/dev/null 2>&1; then
  kubectl apply -f "$repo_root/infrastructure/kubernetes/hpa.yaml"
else
  echo "Metrics Server API is unavailable; HPA not applied. See infrastructure/kubernetes/README.md."
fi

echo "Kubernetes resources are applied. Review status with: kubectl -n $namespace get deployments,pods,services,pvc,jobs"
