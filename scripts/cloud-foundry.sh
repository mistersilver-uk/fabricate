#!/usr/bin/env bash
# Prepares a Claude Code cloud session to run the Foundry container harness.
# Usage: source scripts/cloud-foundry.sh [image-tag]   (default: the tag docker-compose.foundry.yml pins)
#
# Starts the Docker daemon, lets containers reach the session's egress proxy through the
# Docker bridge, and builds a local image that trusts the proxy's CA. Exports FOUNDRY_IMAGE,
# which every harness script reads. Safe to repeat; the session's network policy still applies.

_cloud_foundry() {
  local root tag state bridge=172.17.0.1 relay_port=3128 ca=/root/.ccr/ca-bundle.crt
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" || return 1
  tag="${1:-$(sed -nE 's/.*felddy\/foundryvtt:([0-9.]+).*/\1/p' "$root/docker-compose.foundry.yml" | head -1)}"
  state="${TMPDIR:-/tmp}/fabricate-cloud-foundry"

  if [[ "${CLAUDE_CODE_REMOTE:-}" != "true" || -z "${HTTPS_PROXY:-}" ]]; then
    echo "cloud-foundry: only for a Claude Code cloud session; use Docker directly." >&2
    return 1
  fi
  mkdir -p "$state/image" || return 1

  if ! docker info >/dev/null 2>&1; then
    setsid nohup dockerd >"$state/dockerd.log" 2>&1 </dev/null &
    for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
    docker info >/dev/null 2>&1 || { echo "cloud-foundry: dockerd did not start; see $state/dockerd.log" >&2; return 1; }
  fi

  if ! (exec 3<>"/dev/tcp/$bridge/$relay_port") 2>/dev/null; then
    cat >"$state/relay.mjs" <<'JS'
import net from 'node:net';
const [host, port, upstream] = process.argv.slice(2);
const { hostname, port: upstreamPort } = new URL(upstream);
net
  .createServer((client) => {
    const proxy = net.connect(Number(upstreamPort), hostname);
    client.pipe(proxy).pipe(client);
    client.on('error', () => proxy.destroy());
    proxy.on('error', () => client.destroy());
  })
  .listen(Number(port), host);
JS
    setsid nohup node "$state/relay.mjs" "$bridge" "$relay_port" "$HTTPS_PROXY" >"$state/relay.log" 2>&1 </dev/null &
  fi

  cp "$ca" "$state/image/ca.crt" || return 1
  cat >"$state/image/Dockerfile" <<DOCKER
FROM felddy/foundryvtt:$tag
COPY --chmod=0444 ca.crt /etc/session-ca.crt
ENV HTTPS_PROXY=http://$bridge:$relay_port https_proxy=http://$bridge:$relay_port \\
    NO_PROXY=localhost,127.0.0.1 NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/etc/session-ca.crt \\
    CURL_CA_BUNDLE=/etc/session-ca.crt SSL_CERT_FILE=/etc/session-ca.crt
DOCKER
  docker build -q -t "fabricate-foundry-cloud:$tag" "$state/image" >/dev/null || return 1
  export FOUNDRY_IMAGE="fabricate-foundry-cloud:$tag"
  echo "cloud-foundry: ready; FOUNDRY_IMAGE=$FOUNDRY_IMAGE"
}

_cloud_foundry "$@"
