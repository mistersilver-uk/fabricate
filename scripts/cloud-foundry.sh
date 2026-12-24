#!/usr/bin/env bash
# Prepares a Claude Code cloud session to run the Foundry container harness.
# Usage: source scripts/cloud-foundry.sh [image-tag]   (default: the tag docker-compose.foundry.yml pins)
# Bash only. The tag must match the harness arm: 13.351 for the v13 arm.
#
# Starts the Docker daemon, lets containers reach the session's egress proxy through the
# Docker bridge, and builds a local image that trusts the proxy's CA. Exports FOUNDRY_IMAGE,
# which every harness script reads. Safe to repeat. Every local container
# can use the relay, and the session's network policy still applies to it.

_cloud_foundry() {
  local root tag state bridge relay_port=3128 relay_up= ca=/root/.ccr/ca-bundle.crt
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

  bridge="$(docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}')"
  [[ -n "$bridge" ]] || { echo "cloud-foundry: the Docker bridge has no gateway address." >&2; return 1; }

  # The session proxy's port changes when a session resumes, so a relay is reused only for the same proxy.
  if [[ "$(cat "$state/relay.ready" 2>/dev/null)" != "$HTTPS_PROXY" ]] || ! pgrep -f "$state/relay.mjs" >/dev/null; then
    pkill -f "$state/relay.mjs"
    rm -f "$state/relay.ready"
    cat >"$state/relay.mjs" <<'JS'
import { writeFileSync } from 'node:fs';
import net from 'node:net';
const [host, port, upstream, readyFile] = process.argv.slice(2);
const { hostname, port: upstreamPort } = new URL(upstream);
net
  .createServer((client) => {
    const proxy = net.connect(Number(upstreamPort), hostname);
    client.pipe(proxy).pipe(client);
    client.on('error', () => proxy.destroy());
    proxy.on('error', () => client.destroy());
  })
  .listen(Number(port), host, () => writeFileSync(readyFile, upstream));
JS
    setsid nohup node "$state/relay.mjs" "$bridge" "$relay_port" "$HTTPS_PROXY" "$state/relay.ready" >"$state/relay.log" 2>&1 </dev/null &
  fi
  for _ in $(seq 1 20); do
    [[ -s "$state/relay.ready" ]] && { relay_up=1; break; }
    sleep 0.5
  done
  [[ -n "$relay_up" ]] || { echo "cloud-foundry: the proxy relay did not start; see $state/relay.log" >&2; return 1; }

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
