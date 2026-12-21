# Local Kubernetes deployment

These manifests target a local kind or Minikube cluster. The root `.env` is
the source for local application settings; Kubernetes does not read `.env`
directly. `deploy-local.sh` creates the ConfigMap and Secret from it, then
applies the platform dependencies, one-shot setup/migration Jobs, and APIs.

## Build and load images

Run these commands from the repository root:

```sh
docker build -f Dockerfile.service --build-arg SERVICE=auth-api -t dip-auth-api:local .
docker build -f Dockerfile.service --build-arg SERVICE=image-api -t dip-image-api:local .
docker build -f Dockerfile.service --build-arg SERVICE=image-worker -t dip-image-worker:local .
docker build -f Dockerfile.service --build-arg SERVICE=stats-api -t dip-stats-api:local .
docker build -f infrastructure/rustfs-init/Dockerfile -t dip-rustfs-init:local .
kind load docker-image dip-auth-api:local dip-image-api:local dip-image-worker:local dip-stats-api:local dip-rustfs-init:local --name dip-cluster
```

For Minikube, point Docker at the Minikube daemon before building, or load the
images using the corresponding Minikube image command.

## Configure and deploy

Create `.env` from `.env.example`, then set local passwords and credentials.
The helper reads the root `.env` as a trusted shell-style file. It uses the
database and RabbitMQ primitive settings to build cluster-internal connection
URLs (`postgres:5432` and `rabbitmq:5672`). JWT keys are read from the ignored
`auth-api/jwt-private.pem` and `auth-api/jwt-public.pem` files.

```sh
cp .env.example .env   # only if .env does not already exist
chmod +x infrastructure/kubernetes/deploy-local.sh
./infrastructure/kubernetes/deploy-local.sh
```

The helper creates `dip-config` for non-secret settings and `dip-secrets` for
passwords, credentials, connection URLs, and JWT keys. Its temporary secret
input file is mode 0600 and removed on exit. It never prints secret values.
Do not apply `secrets.example.yaml`; it is documentation-only.

The helper checks the identity of an existing PostgreSQL PVC before changing
Kubernetes resources. PostgreSQL only uses `POSTGRES_DB` and `POSTGRES_USER`
when initializing an empty data directory. If the helper reports an identity
mismatch, stop and reconcile `.env` with the existing database or plan an
explicit data migration. Do not delete the PVC to get past the check.

RabbitMQ also stores users in its PVC. `RABBITMQ_DEFAULT_USER` and
`RABBITMQ_DEFAULT_PASS` initialize a fresh data directory; they do not rotate
credentials in an existing one. Keep `.env` credentials aligned with the
existing RabbitMQ user. Credential rotation needs an explicit RabbitMQ user
update and matching Secret update.

## Verify

```sh
kubectl -n dip get deployments,pods,services,pvc,jobs
kubectl -n dip get endpointslices
kubectl -n dip rollout status deployment/auth-api --timeout=180s
kubectl -n dip rollout status deployment/image-api --timeout=180s
kubectl -n dip rollout status deployment/image-worker --timeout=180s
kubectl -n dip rollout status deployment/stats-api --timeout=180s
```

For an API check without installing an Ingress controller:

```sh
kubectl -n dip port-forward svc/image-api 4001:4001
curl http://localhost:4001/health
```

The Image API Ingress uses `dip.local`; it needs an Ingress controller and a
local hostname mapping. The HPA and Prometheus/Grafana setup are the next
Kubernetes work after this deployment is verified.

## Configuration and secret handling

Non-secret settings such as the database name/user, queue, RustFS bucket and
region, JWT issuer/audience, CORS origins, and worker tuning are stored in the
ConfigMap. Passwords, access credentials, connection URLs containing passwords,
and JWT keys are stored in the Secret. The YAML Secret example contains only
placeholders. Kubernetes Secrets are base64-encoded by default, not encrypted
by that encoding; use a cluster secret manager or encryption at rest for a
shared/production cluster.

Service DNS names, ports, probes, storage claims, and resource requests remain
in the manifests because they describe the Kubernetes environment rather than
per-developer credentials.
