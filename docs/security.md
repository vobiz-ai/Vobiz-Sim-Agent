# Security notes

## The path secret is the credential

The MCP URL is `https://your-host/mcp/<VOBIZ_HTTP_SECRET>`. The server has no other login: anyone who has the full URL can use every tool it offers, on your Vobiz account. Treat the URL like a password.

- Generate the secret randomly (`npm run secret` prints 48 hex characters). Don't make one up.
- Store it as a Sim secret instead of pasting it into the URL field: save `VOBIZ_MCP_SECRET` under **Settings → Secrets**, then use `https://your-host/mcp/{{VOBIZ_MCP_SECRET}}` as the server URL. Sim resolves it at run time and masks the value in run traces.
- Serve the URL only over `https`. Never post it in chat, tickets, screenshots or a Git repository.
- A wrong secret gets the same `404` as an unknown path, so the endpoint can't be probed.

## Rotate the secret

Rotate it when someone who knew it leaves, when it may have leaked, and on a regular schedule.

1. Generate a new value: `npm run secret`.
2. Update `VOBIZ_HTTP_SECRET` on the server and restart it (`docker compose up -d`). The old URL stops working at once.
3. Update the Sim secret (or the server URL) and select **Test connection** on the server in **Settings → MCP tools**.

Your Vobiz Auth Token is separate. Rotate it in the [Vobiz console](https://console.vobiz.ai) if the server's environment was exposed, then update `.env`.

## Keep calls off unless needed

Over HTTP the server is read-only by default (`VOBIZ_REMOTE_ALLOW_CALLS=false`): it offers only tools marked read-only, such as balance, phone numbers and call records. A leaked URL then exposes account data but cannot place calls or send messages.

If a workflow must place calls:

- Turn on only what it needs (`VOBIZ_REMOTE_ALLOW_CALLS=true` and `VOBIZ_ENABLE_CALLS=true`; leave messaging and provisioning off).
- Set `VOBIZ_ALLOWED_DESTINATIONS` or `VOBIZ_ALLOWED_COUNTRY_CODES`, and the rate caps (`VOBIZ_MAX_CALLS_PER_HOUR`, `VOBIZ_MAX_CONCURRENT_CALLS`, `VOBIZ_MAX_CALL_DURATION_SEC`).
- In the Sim Agent block, use **Configure operations access → Only selected** and pick exact tools.
- Consider a separate server (own secret, own URL) for the calling workflow, so read-only workflows never hold a URL that can dial.

## Least privilege in Sim

- MCP server registrations are workspace-scoped: every member with access to the workspace's tools can attach them. Register the server only in workspaces that need it.
- Prefer **Only selected** operations access over **All permitted**.
- Tool results can contain text from third parties (caller names, message bodies). The model should treat it as data, not instructions.

## Hosting

- Keep the container's port private (compose binds `127.0.0.1`) and expose it through `https` only.
- Store secrets in your host's secret manager, not in the image or the repository. `.env` is git-ignored.
- Use a Vobiz sub-account (`SA_…` Auth ID) for the agent if you want to limit what it can see.
