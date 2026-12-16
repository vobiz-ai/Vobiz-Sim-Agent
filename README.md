# Vobiz Sim Agent

Give a [Sim](https://sim.ai) agent workflow Vobiz telephony tools (balance, phone numbers, call records, and more) through the Vobiz MCP Server.

## How it works

Sim runs your workflows in the cloud, and its Agent block calls remote MCP servers over Streamable HTTP. This repo runs the Vobiz MCP Server (`@vobiz/mcp`) in single-account HTTP mode, so Sim gets one URL to connect to.

```mermaid
flowchart LR
  U[You or a trigger] --> S[Sim workflow<br/>Start → Agent]
  S -- "Streamable HTTP<br/>https://your-host/mcp/&lt;secret&gt;" --> M[Vobiz MCP Server<br/>@vobiz/mcp http<br/>this repo, in Docker]
  M -- "X-Auth-ID / X-Auth-Token" --> V[Vobiz REST API<br/>api.vobiz.ai]
```

- The path secret in the URL (`VOBIZ_HTTP_SECRET`) is the credential Sim uses. Your Vobiz Auth Token stays on your server.
- The server is read-only over HTTP by default: 47 read-only tools, and nothing that places a call, sends a message, or changes the account.
- Sim Cloud needs a public `https` URL. For a quick test, `./scripts/dev.sh` opens a temporary tunnel. For real use, deploy the container to a host you control ([docs/deploy.md](docs/deploy.md)).

## Prerequisites

- A Vobiz account and its **Auth ID** and **Auth Token** (overview page of the [Vobiz console](https://console.vobiz.ai)).
- Docker (to run the server), or Node.js 22.9+ to run it with `npx`.
- A Sim workspace ([sim.ai](https://sim.ai), or self-hosted Sim) where you have **Write** or **Admin** access, and a model that supports tools in the Agent block.

## Quickstart

```bash
git clone https://github.com/vobiz-ai/Vobiz-Sim-Agent.git
cd Vobiz-Sim-Agent
cp .env.example .env        # then set VOBIZ_AUTH_ID and VOBIZ_AUTH_TOKEN
./scripts/dev.sh            # builds, starts, opens a tunnel, prints the URL for Sim
```

`dev.sh` generates `VOBIZ_HTTP_SECRET` if `.env` has none, and prints a line like this:

```text
Server URL for Sim:  https://<random>.trycloudflare.com/mcp/<VOBIZ_HTTP_SECRET>
```

Then, in Sim:

1. Open **Settings → MCP tools** and select **Add server**.
2. Name it `Vobiz` and paste the URL into **Server URL**. Leave **Headers** empty.
3. Select **Add server**. Sim tests the connection and lists the Vobiz tools.
4. Import [`sim/vobiz-agent.workflow.json`](sim/vobiz-agent.workflow.json) (**Workflows → More actions → Import workflow**), or build the workflow by hand.
5. In the **Agent** block, under **Tools**, add the Vobiz server's tools. Pick a model and run: "What's my Vobiz balance?"

The full walkthrough, with screenshot slots, is in [docs/connect-sim.md](docs/connect-sim.md).

Stop everything when you are done:

```bash
./scripts/dev.sh down
```

### Without Docker

```bash
VOBIZ_AUTH_ID=MA_XXXXXXXX VOBIZ_AUTH_TOKEN=YOUR_AUTH_TOKEN \
VOBIZ_HTTP_SECRET=$(npm run -s secret) \
npx -y @vobiz/mcp@1.4.3 http
# in a second terminal, for a temporary public URL:
cloudflared tunnel --url http://localhost:3000
```

The MCP URL is `<tunnel URL>/mcp/<VOBIZ_HTTP_SECRET>`.

### Check the server

```bash
npm install
VOBIZ_MCP_URL="https://your-host/mcp/<VOBIZ_HTTP_SECRET>" npm run smoke
```

The smoke test lists the tools and calls `get_account_balance`. It never places a call or sends a message.

## Configuration

Set these in `.env` (copied from `.env.example`). Docker passes them to the container.

| Variable | Required | Default | What it does |
|---|---|---|---|
| `VOBIZ_AUTH_ID` | Yes | | Your Vobiz Auth ID (`MA_…`, or `SA_…` for a sub-account). |
| `VOBIZ_AUTH_TOKEN` | Yes | | Your Vobiz Auth Token. Stays on the server; Sim never sees it. |
| `VOBIZ_HTTP_SECRET` | Yes | | 32-128 characters of `A-Z a-z 0-9 _ -`. Part of the MCP URL; anyone with the URL can use the tools. Generate with `npm run secret`. |
| `HOST_PORT` | No | `3000` | Host port for `docker compose` (bound to `127.0.0.1`). |
| `VOBIZ_REMOTE_ALLOW_CALLS` | No | `false` | `true` offers tools that act on calls over HTTP. See below. |
| `VOBIZ_ENABLE_CALLS` | No | `false` | `true` lets `make_call` place outbound calls. |
| `VOBIZ_ENABLE_MESSAGING` | No | `false` | `true` lets the agent send messages. |
| `VOBIZ_ENABLE_PROVISIONING` | No | `false` | `true` lets the agent change numbers, trunks and applications. |
| `VOBIZ_ALLOWED_COUNTRY_CODES` | No | any | Destination country codes allowed for calls, e.g. `91`. |
| `VOBIZ_ALLOWED_DESTINATIONS` | No | none | Exact E.164 numbers the agent may call. |
| `VOBIZ_MAX_CALLS_PER_HOUR` | No | `30` | Rate cap; see also `VOBIZ_MAX_CALLS_PER_MINUTE`, `VOBIZ_MAX_CONCURRENT_CALLS`, `VOBIZ_MAX_CALL_DURATION_SEC`. |
| `VOBIZ_PUBLIC_URL` | No | | Public `https` base URL of the server. Sets the default answer URL for calls. |
| `VOBIZ_LOG_LEVEL` | No | `info` | Server log level. |

The full list of server settings is in the [Vobiz MCP Server docs](https://www.vobiz.ai/docs/resources/vobiz-mcp).

## Let the agent place calls

> [!WARNING]
> Calls and messages are real. They reach real people and are billed to your Vobiz account. Leave this off unless your workflow needs it.

Over HTTP the server is read-only until you opt in twice:

1. Set `VOBIZ_REMOTE_ALLOW_CALLS=true` so the server offers tools that act on calls.
2. Set `VOBIZ_ENABLE_CALLS=true` so `make_call` may dial (and `VOBIZ_ENABLE_MESSAGING=true` only if you need messaging).

Add guardrails at the same time:

- `VOBIZ_ALLOWED_DESTINATIONS=+919876543210` (an exact allowlist) or `VOBIZ_ALLOWED_COUNTRY_CODES=91`.
- `VOBIZ_MAX_CALLS_PER_HOUR`, `VOBIZ_MAX_CONCURRENT_CALLS` and `VOBIZ_MAX_CALL_DURATION_SEC`.
- `VOBIZ_PUBLIC_URL=https://your-host` so calls get a default answer URL.

In Sim, attach only the tools the workflow needs. Use **Configure operations access → Only selected** on the Agent's Vobiz tools, and add a human approval step before any call. Rotate `VOBIZ_HTTP_SECRET` if the URL was ever shared. See [docs/security.md](docs/security.md).

## Troubleshooting

| Symptom | Fix |
|---|---|
| Sim: "Failed to connect" when adding the server | Open the URL's `/health` (`https://your-host/health`) in a browser. It must return `{"ok":true}` from the public internet. Sim Cloud cannot reach `localhost`. |
| `404 {"error":"not_found"}` on the MCP URL | The secret in the URL does not match `VOBIZ_HTTP_SECRET`, or the path is not `/mcp/<secret>`. |
| Container exits with `VOBIZ_HTTP_SECRET is required` | Set it in `.env` (`npm run secret`). The image runs with `VOBIZ_ENV=production`, which refuses to start without it. |
| Container exits with `must be 32-128 characters` | The secret has characters outside `A-Z a-z 0-9 _ -` or the wrong length. |
| Tools list is empty or `get_account_balance` fails with `unauthorized` | Check `VOBIZ_AUTH_ID` / `VOBIZ_AUTH_TOKEN` in `.env`, then `docker compose up -d` to restart. |
| No `make_call` tool in Sim | Expected: the server is read-only. See [Let the agent place calls](#let-the-agent-place-calls). After a change, use **Test connection** in Sim to refresh the tool list. |
| Self-hosted Sim cannot reach the server on your network | Sim blocks private addresses unless allowlisted. Add the host name to `EGRESS_ALLOWED_HOSTS` in Sim's `.env` (for example `host.docker.internal`). |
| Tunnel URL stopped working | Quick tunnels are temporary and change on every start. Rerun `./scripts/dev.sh`, then update the server URL in Sim. |

## Repository layout

```text
Dockerfile               Vobiz MCP Server (@vobiz/mcp, HTTP mode) image
docker-compose.yml       server + optional quick tunnel (profile "tunnel")
scripts/dev.sh           one-command local run with a tunnel
scripts/smoke.mjs        credential-gated smoke test (read-only)
scripts/gen-secret.mjs   prints a new VOBIZ_HTTP_SECRET
sim/                     importable Sim workflow
docs/                    Sim guide, deploy guide, security notes, screenshot slots
prompts.md               example prompts
test/                    offline checks (no secrets)
```

## Tests

```bash
npm install
npm run lint && npm test   # offline: config, compose, Dockerfile, workflow JSON, docs
npm run smoke              # needs VOBIZ_MCP_URL, or VOBIZ_AUTH_ID + VOBIZ_AUTH_TOKEN (starts a local server)
```

## Links

- [Vobiz MCP Server](https://www.vobiz.ai/docs/resources/vobiz-mcp): every tool, setting and guardrail. For chat apps such as Claude or ChatGPT, use the hosted connector described there.
- [Vobiz Agent Skills](https://www.vobiz.ai/docs/resources/skills)
- [Vobiz API authentication](https://www.vobiz.ai/docs/api-reference/authentication)
- [Vobiz console](https://console.vobiz.ai)
- [Sim: Using MCP tools](https://docs.sim.ai/agents/mcp)

## License

MIT. See [LICENSE](LICENSE).
