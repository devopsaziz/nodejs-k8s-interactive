param([string]$image)
$path = "k8s\app\deployment.yaml"
(Get-Content $path) -replace 'docker.io/your-dockerhub-username/nodejs-k8s-interactive:latest', $image | Set-Content $path
Write-Host "[i] Updated image in $path to $image"
