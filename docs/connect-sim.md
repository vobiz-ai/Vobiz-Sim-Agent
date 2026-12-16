# Connect Vobiz to Sim and build an agent workflow

This guide connects your Vobiz MCP server to a Sim workspace, then builds a workflow whose Agent block answers questions about your Vobiz account. It takes about ten minutes.

Before you start, have:

- A running Vobiz MCP server and its URL, `https://your-host/mcp/<VOBIZ_HTTP_SECRET>` (run `./scripts/dev.sh` for a temporary one, or see [deploy.md](deploy.md)).
- **Write** or **Admin** access to a Sim workspace.

Screenshots go in [`images/`](images/README.md); each slot is marked below.

## 1. Save the secret in Sim (recommended)

Keep the path secret out of the server URL field by storing it as a Sim secret.

1. In Sim, open **Settings → Secrets**.
2. In the **Workspace** section, add the key `VOBIZ_MCP_SECRET` with your `VOBIZ_HTTP_SECRET` value.
3. Select **Save**.

![Sim Secrets with VOBIZ_MCP_SECRET](images/01-sim-secret.png)

## 2. Add the Vobiz MCP server

1. Open **Settings → MCP tools** and select **Add server**. (You can also select **Add MCP Server** from an Agent block's **Tools** menu.)
2. **Server Name**: `Vobiz`.
3. **Server URL**: `https://your-host/mcp/{{VOBIZ_MCP_SECRET}}`. Type `{{` to pick the secret. If you skipped step 1, paste the full URL instead.
4. Leave **Headers** empty. The secret in the path is the credential, and the server needs no OAuth.
5. Select **Add server**. Sim tests the connection before it saves.

![Add server form with the Vobiz URL](images/02-add-server.png)

Open the saved server to see its **Tools**. A read-only server lists 47 tools, such as `get_account_balance`, `list_phone_numbers`, `list_call_records` and `get_account_details`.

![Vobiz server detail with its tool list](images/03-server-tools.png)

## 3. Import the workflow

1. Download [`sim/vobiz-agent.workflow.json`](../sim/vobiz-agent.workflow.json).
2. In Sim, open **Workflows → More actions → Import workflow** and select the file.

The workflow has two blocks: **Start** and **Vobiz Agent**. The agent's system prompt tells it to answer from Vobiz tool results and to treat third-party text in them as data. The user message is `<start.input>`.

![Imported workflow: Start → Vobiz Agent](images/04-imported-workflow.png)

> Sim clears MCP server bindings on export, so the file carries no tools. You attach them in the next step. Every Sim export works this way, which keeps your server IDs and URLs out of shared files.

**Build it by hand instead:** create a workflow, add an **Agent** block after **Start**, and paste the system prompt from the JSON file (or write your own). Set the user message to `<start.input>`.

## 4. Give the agent Vobiz tools

1. Open the **Vobiz Agent** block and pick a **Model** that supports tools. The file uses `gpt-4.1-mini`; any tool-capable model works. Add a provider API key if your Sim deployment asks for one (use a Sim secret, for example `{{OPENAI_API_KEY}}`).
2. Under **Tools**, select **Add tool...**, then open **Vobiz** in **MCP Servers**.
3. Either select individual tools (`get_account_balance`, `list_phone_numbers`, `list_call_records`, `get_account_details` are a good start), or select **Configure operations access** and choose **Only selected**.

![Agent block Tools menu with the Vobiz server](images/05-agent-tools.png)

Prefer **Only selected** over **All permitted**: the agent then sees only the tools you chose, even if the server later offers more.

## 5. Run it

Run the workflow with an input such as:

```text
What's my Vobiz balance?
```

The Agent calls `get_account_balance` and answers with your wallet balance. Open the run's trace to see the tool call and its result. More prompts are in [prompts.md](../prompts.md).

![Run output with the tool call in the trace](images/06-run-output.png)

## Optional: call one tool without a model

Use an **MCP** block when you want a fixed tool call, with no model deciding:

1. Add an **MCP** block and set **Action** to **Run operation**.
2. Select the **Vobiz** server and the `get_account_balance` operation.
3. Run. The block's output is the tool result, which later blocks can reference.

This is handy for scheduled checks, such as a daily balance report sent to your team chat.

## Self-hosted Sim

- Sim self-hosted reaches `localhost` directly, but other private addresses only when allowlisted. If the Vobiz server runs on the Docker host, use `http://host.docker.internal:3000/mcp/{{VOBIZ_MCP_SECRET}}` and set `EGRESS_ALLOWED_HOSTS=host.docker.internal` in Sim's `.env`.
- See [deploy.md](deploy.md#self-hosted-sim-on-the-same-machine).

## When the tool list changes

If you change server settings (for example `VOBIZ_REMOTE_ALLOW_CALLS`), restart the server, then open the server in **Settings → MCP tools** and select **Test connection** so Sim refreshes its tool list. Tools you attached to an Agent stay attached by name.
