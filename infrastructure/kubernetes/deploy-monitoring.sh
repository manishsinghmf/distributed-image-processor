#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
namespace="dip"

kubectl cluster-info >/dev/null
kubectl -n "$namespace" get service stats-api rabbitmq >/dev/null

kubectl create configmap grafana-dashboard -n "$namespace" \
  --from-file=dashboard.json="$repo_root/infrastructure/kubernetes/grafana-dashboard.json" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl apply -f "$repo_root/infrastructure/kubernetes/monitoring.yaml"
kubectl -n "$namespace" rollout restart deployment/prometheus
kubectl -n "$namespace" rollout status deployment/prometheus --timeout=180s
kubectl -n "$namespace" rollout status deployment/grafana --timeout=180s
kubectl -n "$namespace" rollout status deployment/kube-state-metrics --timeout=180s

echo "Monitoring is deployed. Open Grafana with: kubectl -n $namespace port-forward svc/grafana 3000:3000"
