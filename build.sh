#!/bin/sh
set -e
IMAGE="harbor.workspace.net/base/vpn/zt-server:$(date +%s)"
docker build -t "${IMAGE}" .
sed -i.bak "s|^    image: .*|    image: ${IMAGE}|" compose.yaml
rm -f compose.yaml.bak
echo "Built: ${IMAGE}"
echo "Start with: docker compose up -d"
