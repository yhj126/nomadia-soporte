#!/usr/bin/env bash
# Inicia los servicios de Nomadia con puertos accesibles solo desde esta máquina.
set -euo pipefail
cd "$(dirname "$0")/.."
docker_bin=$(command -v docker)
export NOMADIA_DOCKER_BIN="$docker_bin"
wrapper=$(mktemp -d)
trap 'rm -rf "$wrapper"' EXIT

# La CLI 3.6 publica host:puerto sin indicar IP. Docker Desktop puede ignorar
# la IP por defecto del puente, así que indicamos loopback en cada publicación.
cat > "$wrapper/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
args=()
publish=false
for arg in "$@"; do
  if [[ "$publish" == true && "$arg" =~ ^[0-9]+:[0-9]+(/tcp)?$ ]]; then
    arg="127.0.0.1:$arg"
  fi
  args+=("$arg")
  if [[ "$arg" == "-p" || "$arg" == "--publish" ]]; then publish=true; else publish=false; fi
done
exec "$NOMADIA_DOCKER_BIN" "${args[@]}"
DOCKER
chmod 700 "$wrapper/docker"
export PATH="$wrapper:$PATH"
npx --yes supabase@3.6.0 start \
  --exclude realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
