# Local Kubernetes deployment

These manifests target a local cluster such as kind or Minikube with a default
StorageClass. Images are built from the repository root; make them visible to
your cluster before applying `apps.yaml`:

```sh
docker build -f Dockerfile.service --build-arg SERVICE=auth-api -t dip-auth-api:local .
docker build -f Dockerfile.service --build-arg SERVICE=image-api -t dip-image-api:local .
docker build -f Dockerfile.service --build-arg SERVICE=image-worker -t dip-image-worker:local .
docker build -f Dockerfile.service --build-arg SERVICE=stats-api -t dip-stats-api:local .
docker build -f infrastructure/rustfs-init/Dockerfile -t dip-rustfs-init:local .
# kind: kind load docker-image dip-auth-api:local dip-image-api:local dip-image-worker:local dip-stats-api:local dip-rustfs-init:local
# Minikube: eval "$(minikube docker-env)" and run all five build commands in that shell.
```

Create the secret file from the example, replace every placeholder, then apply
dependencies before jobs and APIs:

```sh
cp infrastructure/kubernetes/secrets.example.yaml /tmp/dip-secrets.yaml
# Edit /tmp/dip-secrets.yaml; never commit real keys.
kubectl apply -f infrastructure/kubernetes/namespace.yaml
kubectl apply -f /tmp/dip-secrets.yaml
kubectl apply -f infrastructure/kubernetes/platform.yaml
kubectl -n dip rollout status deployment/postgres
kubectl -n dip rollout status deployment/rabbitmq
kubectl -n dip rollout status deployment/rustfs
kubectl apply -f infrastructure/kubernetes/apps.yaml
kubectl -n dip wait --for=condition=complete job/rustfs-init job/auth-migrate job/image-migrate --timeout=180s
kubectl -n dip rollout status deployment/auth-api
kubectl -n dip rollout status deployment/image-api
kubectl -n dip rollout status deployment/image-worker
kubectl -n dip rollout status deployment/stats-api
```

The Auth API, Image API, worker, and Stats API all use one PostgreSQL database.
The one-shot jobs apply the two existing migration systems and create the
RustFS `images` bucket. Image API is exposed by Ingress at `dip.local`; install
an ingress controller and map that hostname to its local address. For a
controller-free check, use `kubectl -n dip port-forward svc/image-api 4001:4001`
and access `http://localhost:4001`.

The HPA and Prometheus/Grafana manifests are intentionally outside this initial
container and service deployment.
