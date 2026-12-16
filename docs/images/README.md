# Screenshot slots

Add these PNG files (about 1600 px wide, light theme) for [connect-sim.md](../connect-sim.md). Hide private account data: the secret, Auth ID, balances, and phone numbers you don't want public. Keep the Sim UI and the Vobiz server name visible.

| File | What to capture |
|---|---|
| `01-sim-secret.png` | **Settings → Secrets**, workspace section, with the `VOBIZ_MCP_SECRET` row (value masked). |
| `02-add-server.png` | **Settings → MCP tools → Add server** form: name `Vobiz`, URL `https://your-host/mcp/{{VOBIZ_MCP_SECRET}}`, empty headers. |
| `03-server-tools.png` | The saved Vobiz server's detail view with its **Tools** list. |
| `04-imported-workflow.png` | The canvas after import: **Start → Vobiz Agent**. |
| `05-agent-tools.png` | The Agent block's **Tools** menu with **MCP Servers → Vobiz** open, or **Configure operations access → Only selected**. |
| `06-run-output.png` | A run of "What's my Vobiz balance?" with the `get_account_balance` call visible in the trace. |
