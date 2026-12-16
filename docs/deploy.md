# Deploy the Vobiz MCP server

Sim Cloud calls your MCP server from the internet, so the server needs a stable public `https` URL. The `Dockerfile` in this repo runs anywhere that runs a container. These notes stay generic: use the host you already know.

## What every host needs

| Setting | Value |
|---|---|
| Image | Build from this repo's `Dockerfile` (it installs `@vobiz/mcp@1.4.3`). |
| Port | The container listens on `3000` (`PORT`). Map it to the host's public `https` port. |
| Health check | `GET /health` returns `{"ok":true}`. It needs no secret and returns no data. |
| Secrets | `VOBIZ_AUTH_ID`, `VOBIZ_AUTH_TOKEN`, `VOBIZ_HTTP_SECRET`. Store them in the host's secret manager, never in the image. |
| Optional | `VOBIZ_PUBLIC_URL=https://your-host` (needed only if you enable calls). |
| Instances | One instance is enough. The server is stateless for MCP requests. |
| TLS | Terminate `https` at the host or a reverse proxy. Don't expose plain `http` publicly: the secret is in the URL. |

Your Sim server URL is then `https://your-host/mcp/<VOBIZ_HTTP_SECRET>`.

After deploying, check it from your machine:

```bash
VOBIZ_MCP_URL="https://your-host/mcp/<VOBIZ_HTTP_SECRET>" npm run smoke
```

## A virtual machine with Docker

```bash
git clone https://github.com/vobiz-ai/Vobiz-Sim-Agent.git && cd Vobiz-Sim-Agent
cp .env.example .env && chmod 600 .env   # fill in the three secrets
docker compose up -d --build
```

Compose binds the port to `127.0.0.1:3000`. Put a reverse proxy with a certificate in front of it (Caddy, nginx, or your cloud load balancer) and forward `https://your-host` to `http://127.0.0.1:3000`. Long-lived responses must not be buffered: Streamable HTTP can stream.

## A container platform (managed)

Most platforms that deploy from a Git repo or a `Dockerfile` work the same way:

1. Create a service from this repository (or push the built image to your registry).
2. Set the port to `3000` and the health check path to `/health`.
3. Add `VOBIZ_AUTH_ID`, `VOBIZ_AUTH_TOKEN` and `VOBIZ_HTTP_SECRET` as secret environment variables.
4. Deploy, then copy the service's public `https` URL.

If the platform scales to zero, the first request after idle may be slow. Sim waits up to 30 seconds per connection attempt, which is usually enough.

## Kubernetes

Run the image as a `Deployment` with one replica, a `Service`, and your usual `Ingress` with TLS. Put the three secrets in a `Secret` and load them with `envFrom`. Use `/health` for the liveness and readiness probes.

## Self-hosted Sim on the same machine

If you self-host Sim (its `docker-compose.prod.yml`), Sim can reach this server without a public URL:

- Run this repo's compose on the same host, then use `http://host.docker.internal:3000/mcp/<VOBIZ_HTTP_SECRET>` as the server URL in Sim.
- Sim refuses private addresses unless they are allowlisted. Add `EGRESS_ALLOWED_HOSTS=host.docker.internal` to Sim's `.env` and restart Sim.
- On Linux, this compose file publishes the port on `127.0.0.1` only, which other containers can't reach through the host gateway. Join the server to Sim's network instead (`docker network connect <sim-project>_default vobiz-sim-agent-vobiz-mcp-1`), use `http://vobiz-sim-agent-vobiz-mcp-1:3000/mcp/<VOBIZ_HTTP_SECRET>` as the URL, and put that container name in `EGRESS_ALLOWED_HOSTS`.

## Temporary tunnel (testing only)

`./scripts/dev.sh` starts the server plus a quick tunnel that prints a random `https://<name>.trycloudflare.com` address. It is meant for a short test: the address changes on every start and has no uptime guarantee. Stop it with `./scripts/dev.sh down` when you are done.
