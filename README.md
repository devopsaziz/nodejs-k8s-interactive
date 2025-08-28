# Node.js on Kubernetes — Interactive (No Helm, Full App)

This repo contains an **interactive Node.js app** for Kubernetes with:
- UI at `/` (buttons to call APIs)
- APIs: `/api/time`, `/api/echo` (POST), `/api/click` (POST), `/api/cpu-burn?ms=1500`
- `/metrics` (Prometheus), `/healthz` (probes), `/events` (SSE)
- Raw Kubernetes manifests (no Helm)
- PowerShell script to update image string in Deployment

## Quickstart (Windows PowerShell)

```powershell
# 0) Start cluster
minikube start --cpus 2 --memory 4096
minikube addons enable ingress
minikube addons enable metrics-server

# 1) Build image (pick one)

# A) Build INSIDE Minikube (no push)
$env:DOCKER_USER = "dev"
minikube -p minikube docker-env --shell powershell | Invoke-Expression
docker build -t "docker.io/$env:DOCKER_USER/nodejs-k8s-interactive:latest" .
.\scripts\replace-image.ps1 "docker.io/$env:DOCKER_USER/nodejs-k8s-interactive:latest"

# B) Build & push to Docker Hub
$env:DOCKER_USER = "<your-dockerhub-username>"
docker login
docker build -t "docker.io/$env:DOCKER_USER/nodejs-k8s-interactive:latest" .
docker push "docker.io/$env:DOCKER_USER/nodejs-k8s-interactive:latest"
.\scripts\replace-image.ps1 "docker.io/$env:DOCKER_USER/nodejs-k8s-interactive:latest"

# 2) Deploy
kubectl apply -f k8s\namespaces.yaml
kubectl apply -f k8s\app\configmap.yaml
kubectl apply -f k8s\app\deployment.yaml
kubectl apply -f k8s\app\service.yaml
kubectl apply -f k8s\app\hpa.yaml
kubectl apply -f k8s\app\ingress.yaml

# 3) Access
# Option A: Port-forward ingress controller
kubectl -n ingress-nginx port-forward svc/ingress-nginx-controller 8080:80
# Open http://localhost:8080/

# Option B: Use NodePort directly
$NODEPORT = kubectl -n ingress-nginx get svc ingress-nginx-controller -o jsonpath='{.spec.ports[?(@.port==80)].nodePort}'
start "http://$(minikube ip):$NODEPORT/"
```
