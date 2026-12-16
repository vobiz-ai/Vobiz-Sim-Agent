// Offline checks: no network, no secrets. Run with `npm test`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { SECRET_PATTERN, generateSecret } from "../scripts/gen-secret.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const pkg = JSON.parse(read("package.json"));

function parseEnv(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

test(".env.example ships placeholders and read-only defaults", () => {
  const env = parseEnv(read(".env.example"));
  assert.equal(env.VOBIZ_AUTH_ID, "MA_XXXXXXXX");
  assert.equal(env.VOBIZ_AUTH_TOKEN, "YOUR_AUTH_TOKEN");
  assert.equal(env.VOBIZ_HTTP_SECRET, "", "secret must be empty so nobody reuses a published one");
  for (const flag of ["VOBIZ_REMOTE_ALLOW_CALLS", "VOBIZ_ENABLE_CALLS", "VOBIZ_ENABLE_MESSAGING", "VOBIZ_ENABLE_PROVISIONING"]) {
    assert.equal(env[flag], "false", `${flag} must default to false`);
  }
});

test("generated secrets match the server's accepted format", () => {
  for (let i = 0; i < 20; i++) assert.match(generateSecret(), SECRET_PATTERN);
  assert.doesNotMatch("too-short", SECRET_PATTERN);
  assert.doesNotMatch("a".repeat(31), SECRET_PATTERN);
  assert.doesNotMatch(`${"a".repeat(40)}/x`, SECRET_PATTERN);
});

test("Dockerfile pins the same @vobiz/mcp version as package.json and fails closed", () => {
  const dockerfile = read("Dockerfile");
  const version = pkg.devDependencies["@vobiz/mcp"];
  assert.match(version, /^\d+\.\d+\.\d+$/, "pin an exact version");
  assert.match(dockerfile, new RegExp(`ARG VOBIZ_MCP_VERSION=${version.replaceAll(".", "\\.")}\\b`));
  assert.match(dockerfile, /VOBIZ_ENV=production/, "production mode refuses to start without a secret");
  assert.match(dockerfile, /VOBIZ_REMOTE_ALLOW_CALLS=false/);
  assert.match(dockerfile, /HOST=0\.0\.0\.0/);
  assert.match(dockerfile, /^USER node$/m);
  assert.match(dockerfile, /CMD \["vobiz-mcp", "http"\]/);
});

test("README and deploy guide mention the pinned version", () => {
  const version = pkg.devDependencies["@vobiz/mcp"];
  assert.ok(read("README.md").includes(`@vobiz/mcp@${version}`));
  assert.ok(read("docs/deploy.md").includes(`@vobiz/mcp@${version}`));
});

test("docker-compose.yml keeps the port private and the tunnel opt-in", () => {
  const compose = parseYaml(read("docker-compose.yml"));
  const mcp = compose.services["vobiz-mcp"];
  assert.equal(mcp.env_file, ".env");
  for (const p of mcp.ports) assert.ok(String(p).startsWith("127.0.0.1:"), `port ${p} must bind to 127.0.0.1`);
  assert.equal(String(mcp.environment.PORT), "3000");
  assert.equal(mcp.environment.VOBIZ_ENV, "production");
  const tunnel = compose.services.tunnel;
  assert.deepEqual(tunnel.profiles, ["tunnel"], "the tunnel must only start with --profile tunnel");
  assert.match(tunnel.image, /:\d{4}\.\d+\.\d+$/, "pin the tunnel image version");
  assert.match(tunnel.command, /--url http:\/\/vobiz-mcp:3000/);
});

test("Sim workflow export is valid and carries no secrets or bindings", () => {
  const wf = JSON.parse(read("sim/vobiz-agent.workflow.json"));
  assert.equal(wf.version, "1.0");
  const blocks = Object.values(wf.state.blocks);
  const start = blocks.find((b) => b.type === "start_trigger");
  const agent = blocks.find((b) => b.type === "agent");
  assert.ok(start && agent, "needs a Start and an Agent block");
  for (const b of blocks) assert.equal(wf.state.blocks[b.id], b, "block keys must equal block ids");
  assert.ok(
    wf.state.edges.some((e) => e.source === start.id && e.target === agent.id),
    "Start must connect to the Agent",
  );
  const sb = agent.subBlocks;
  assert.ok(sb.model.value, "model set");
  assert.ok(!sb.apiKey?.value, "no API key in the export");
  assert.deepEqual(sb.tools.value, [], "MCP bindings are workspace-specific; users attach tools after import");
  const messages = sb.messages.value;
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /Vobiz/);
  assert.equal(messages.at(-1).content, "<start.input>");
  const raw = read("sim/vobiz-agent.workflow.json");
  assert.doesNotMatch(raw, /\/mcp\/[A-Za-z0-9_-]{32,}/, "no MCP URL with a secret");
  assert.doesNotMatch(raw, /workspaceId/, "no workspace IDs");
});

test("every screenshot referenced in the docs has a slot in docs/images/README.md", () => {
  const slots = read("docs/images/README.md");
  const guide = read("docs/connect-sim.md");
  const refs = [...guide.matchAll(/\(images\/([\w-]+\.png)\)/g)].map((m) => m[1]);
  assert.ok(refs.length >= 5);
  for (const ref of refs) assert.ok(slots.includes(ref), `${ref} missing from docs/images/README.md`);
});

test("relative links in Markdown files point at files that exist", () => {
  const files = ["README.md", "docs/connect-sim.md", "docs/deploy.md", "docs/security.md", "docs/images/README.md"];
  for (const file of files) {
    for (const m of read(file).matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)(#[^)]*)?\)/g)) {
      const target = path.resolve(root, path.dirname(file), m[1]);
      if (m[1].startsWith("images/") && m[1].endsWith(".png")) continue; // screenshot slots, added later
      assert.ok(existsSync(target), `${file}: broken link ${m[1]}`);
    }
  }
});

test("no tracked file contains real-looking credentials", () => {
  let files;
  try {
    files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !f.startsWith("node_modules/") && f !== "package-lock.json");
  } catch {
    return; // not a git checkout
  }
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /\b[MS]A_(?!XXXXXXXX\b)[A-Z0-9]{8,}\b/, `${f}: looks like a real Auth ID`);
    assert.doesNotMatch(text, /sk-[A-Za-z0-9_-]{20,}/, `${f}: looks like an API key`);
  }
});

test("wording rules: Auth ID / Auth Token, never 'API key' for Vobiz", () => {
  for (const f of ["README.md", "docs/connect-sim.md", "docs/deploy.md", "docs/security.md"]) {
    assert.doesNotMatch(read(f), /Vobiz API key/i, `${f}: say Auth ID / Auth Token`);
  }
});
