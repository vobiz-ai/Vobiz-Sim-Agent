#!/usr/bin/env node
/**
 * Smoke test: connects to a Vobiz MCP HTTP server over Streamable HTTP, lists the tools and calls the
 * read-only get_account_balance tool. It never places a call or sends a message.
 *
 * Two modes:
 *   1. Test a running server (local, tunnel or deployed):
 *        VOBIZ_MCP_URL=https://your-host/mcp/<VOBIZ_HTTP_SECRET> npm run smoke
 *   2. Start a throwaway local server with your credentials, test it, stop it:
 *        VOBIZ_AUTH_ID=... VOBIZ_AUTH_TOKEN=... npm run smoke
 *
 * With neither VOBIZ_MCP_URL nor credentials set, it prints "skipped" and exits 0 (offline CI).
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// Tools that act on calls or spend money. Over HTTP they must be absent unless VOBIZ_REMOTE_ALLOW_CALLS=true.
const ACTING_TOOLS = ["make_call", "send_message", "end_call", "transfer_call", "buy_phone_number", "release_phone_number"];

const redact = (url) => url.replace(/\/(mcp|sse)\/[^/?#]+/, "/$1/<VOBIZ_HTTP_SECRET>");

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(base, child, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server exited early with code ${child.exitCode}`);
    try {
      const r = await fetch(`${base}/health`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("server did not become healthy in time");
}

async function startLocalServer() {
  const require = createRequire(import.meta.url);
  const pkgJson = require.resolve("@vobiz/mcp/package.json");
  const bin = path.join(path.dirname(pkgJson), "dist", "index.js");
  const port = await freePort();
  const secret = randomBytes(24).toString("hex");
  const child = spawn(process.execPath, [bin, "http"], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      VOBIZ_HTTP_SECRET: secret,
      VOBIZ_REMOTE_ALLOW_CALLS: "false",
      VOBIZ_ENABLE_CALLS: "false",
      VOBIZ_ENABLE_MESSAGING: "false",
      VOBIZ_ENABLE_PROVISIONING: "false",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d.toString()));
  const base = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(base, child);
  } catch (err) {
    child.kill("SIGTERM");
    throw new Error(`${err.message}\n${stderr.replaceAll(secret, "<secret>")}`);
  }
  return { url: `${base}/mcp/${secret}`, stop: () => child.kill("SIGTERM") };
}

async function main() {
  const hasUrl = !!process.env.VOBIZ_MCP_URL?.trim();
  const hasCreds = !!(process.env.VOBIZ_AUTH_ID?.trim() && process.env.VOBIZ_AUTH_TOKEN?.trim());
  if (!hasUrl && !hasCreds) {
    console.log("smoke: skipped (set VOBIZ_MCP_URL, or VOBIZ_AUTH_ID and VOBIZ_AUTH_TOKEN)");
    return;
  }

  let local;
  let url = process.env.VOBIZ_MCP_URL?.trim();
  if (!url) {
    local = await startLocalServer();
    url = local.url;
    console.log("smoke: started a local Vobiz MCP HTTP server (read-only)");
  }
  console.log(`smoke: connecting to ${redact(url)}`);

  const client = new Client({ name: "vobiz-sim-agent-smoke", version: "1.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(url)));
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    console.log(`smoke: ${names.length} tools listed`);
    if (!names.includes("get_account_balance")) throw new Error("get_account_balance is not offered by this server");
    const acting = ACTING_TOOLS.filter((n) => names.includes(n));
    if (acting.length) {
      console.log(`smoke: WARNING call/message tools are exposed (${acting.join(", ")}); VOBIZ_REMOTE_ALLOW_CALLS is on`);
    } else {
      console.log("smoke: read-only check passed (no call or message tools exposed)");
    }

    const result = await client.callTool({ name: "get_account_balance", arguments: {} });
    if (result.isError) throw new Error(`get_account_balance failed: ${JSON.stringify(result.content).slice(0, 300)}`);
    // Print only the shape (wallet currencies), not amounts or IDs, so the output is safe to paste in an issue.
    const text = (result.content ?? []).find((c) => c.type === "text")?.text ?? "{}";
    let summary = "returned a result";
    try {
      const data = result.structuredContent ?? JSON.parse(text);
      const wallets = Array.isArray(data.balances) ? data.balances.map((b) => b.currency).join(", ") : "n/a";
      summary = `ok=${data.ok ?? true}, wallets: ${wallets}`;
    } catch {
      /* non-JSON text: keep the generic summary */
    }
    console.log(`smoke: get_account_balance -> ${summary}`);
    console.log("smoke: OK");
  } finally {
    await client.close().catch(() => {});
    local?.stop();
  }
}

main().catch((err) => {
  console.error(`smoke: FAILED ${err.message}`);
  process.exit(1);
});
