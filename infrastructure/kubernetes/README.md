# Local Kubernetes deployment

These manifests target a local kind or Minikube cluster. The root `.env` is
the source for local application settings; Kubernetes does not read `.env`
directly. `deploy-local.sh` creates the ConfigMap and Secret from it, then applies the
platform dependencies, initializes RustFS, runs the image and Auth database
migrations in order, and deploys the APIs.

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
The helper runs `image-migrate` before `auth-migrate`: Prisma requires an empty
schema for its initial migration, and Auth tables must not be created before
Prisma initializes the shared database.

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
local hostname mapping.

## Horizontal Pod Autoscaler

`hpa.yaml` scales the image-worker Deployment using average CPU
utilization. It keeps at least 2 workers, can grow to 6, and aims for 70% of
the CPU request per worker. The worker requests `500m`, so the target is about
`350m` CPU per pod on average. HPA changes the Deployment's replica count, so
`apps.yaml` deliberately leaves `image-worker.spec.replicas` unset.

CPU-based HPA needs the Metrics Server API. Check it before applying the HPA:

```sh
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl top nodes
kubectl top pods -n dip
```

If those metrics commands work, apply and inspect the HPA:

```sh
kubectl apply -f infrastructure/kubernetes/hpa.yaml
kubectl -n dip get hpa image-worker
kubectl -n dip describe hpa image-worker
```

If the APIService is missing, install Metrics Server first. This pinned
upstream release supports current Kubernetes versions; the helper applies
`hpa.yaml` automatically after it detects the Metrics API, otherwise it
reports that HPA was skipped.

```sh
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.2/components.yaml
kubectl -n kube-system rollout status deployment/metrics-server --timeout=180s
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl top nodes
```

If the Metrics Server Pod is running but its logs show kubelet certificate
verification errors, kind may need the testing-only `--kubelet-insecure-tls`
option. Inspect logs first:

```sh
kubectl -n kube-system logs deployment/metrics-server
```

Only when those logs show a kubelet TLS verification error, add the option and
wait for the rollout:

```sh
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
kubectl -n kube-system rollout status deployment/metrics-server --timeout=180s
```

This disables validation of kubelet serving certificates, so keep it limited
to the local kind cluster. Metrics Server collects resource metrics for
`kubectl top` and CPU/memory-based HPA; it is not the Prometheus/Grafana
monitoring stack.

Once `kubectl top` returns values, apply the HPA directly:

```sh
kubectl apply -f infrastructure/kubernetes/hpa.yaml
```

There is no need to rerun the full deployment helper just to apply the HPA;
that helper also recreates the migration/init Jobs and restarts the APIs.
CPU-based HPA reacts to CPU load. Scaling directly from RabbitMQ queue depth
would require a custom/external metrics adapter and is outside this first HPA.

To observe scaling, create CPU load on image-worker and watch:

```sh
kubectl -n dip get hpa image-worker --watch
kubectl -n dip get deployment image-worker --watch
```

After stopping the load, HPA should reduce replicas toward the minimum of 2.

## Prometheus and Grafana

Prometheus scrapes the Stats API, RabbitMQ's Prometheus plugin, kube-state-metrics,
and Kubernetes kubelet/cAdvisor metrics every 15 seconds. The latter two
targets provide worker replica counts and per-worker-pod CPU and memory usage.
The RabbitMQ plugin provides queue-ready, unacknowledged, published,
acknowledged, and consumer metrics. Grafana uses Prometheus as a provisioned
data source and loads the dashboard from `grafana-dashboard.json`. Prometheus
and Grafana each have a PVC and are ClusterIP-only Services; use
port-forwarding for local browser access.
Prometheus uses a `Recreate` deployment strategy so two replicas never try to
open the same single-writer TSDB PVC during an update; expect a short scrape
gap when Prometheus restarts. kube-state-metrics probes use its `/livez` and
`/readyz` endpoints.

When checking RabbitMQ metrics with `curl`, avoid `grep -m` because it closes
the pipe early and can make curl report error 23 after successful output. To
print a few matching lines while consuming the full response, use:

```sh
kubectl -n dip run rabbitmq-metrics-check --rm -i --restart=Never \
  --image=curlimages/curl:8.12.1 --command -- sh -c \
  'curl -fsS http://rabbitmq:15692/metrics | grep "^rabbitmq_" | sed -n "1,5p"'
```

`/metrics` is intentionally available without a user JWT for internal
Prometheus scraping. The Stats API has no external Service or Ingress, while
the user-facing `/stats` endpoint remains JWT-protected. In a shared cluster,
add a supported network restriction or scrape authentication before exposing
this endpoint to other workloads.

The Stats API source changed to allow scraping, and the RabbitMQ deployment
enables its Prometheus plugin through `platform.yaml`. Apply the platform
configuration and rebuild/reload the Stats API before deploying monitoring:

```sh
docker build -f Dockerfile.service --build-arg SERVICE=stats-api -t dip-stats-api:local .
kind load docker-image dip-stats-api:local --name dip-cluster
kubectl apply -f infrastructure/kubernetes/platform.yaml
kubectl -n dip rollout status deployment/rabbitmq --timeout=180s
kubectl -n dip rollout restart deployment/stats-api
kubectl -n dip rollout status deployment/stats-api --timeout=180s
./infrastructure/kubernetes/deploy-monitoring.sh
```

The monitoring deploy script creates/updates the dashboard ConfigMap and
applies Prometheus and Grafana. Check their Pods and Services:

```sh
kubectl -n dip get deployments,pods,services,pvc
kubectl -n dip port-forward svc/prometheus 9090:9090
```

Open `http://localhost:9090/targets` and confirm the `stats-api`, `rabbitmq`,
`kube-state-metrics`, and `kubernetes-cadvisor` targets are `UP`. Stop that
port-forward with Ctrl+C, then open Grafana:

```sh
kubectl -n dip port-forward svc/grafana 3000:3000
```

Visit `http://localhost:3000`. Anonymous access is configured as Viewer for
this local port-forward workflow; the provisioned Distributed Image Processor
dashboard is in its folder. Metrics Server (used by HPA and `kubectl top`) and
Prometheus (time-series storage and queries) serve different purposes.

The Prometheus service account can discover nodes and scrape kubelet cAdvisor
metrics using a bearer token. TLS certificate verification is disabled for
this local-cluster scrape because kind/Minikube kubelet certificates may not
be trusted by Prometheus; do not copy this setting into a shared cluster
without configuring trusted kubelet certificates. RabbitMQ's metrics endpoint
is cluster-internal and should not be exposed outside the cluster.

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
