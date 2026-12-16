#!/usr/bin/env node
// Prints a new random VOBIZ_HTTP_SECRET (48 hex characters). Paste it into .env.
// The secret is part of the MCP URL and is the only credential guarding it: treat it like a password.
import { randomBytes } from "node:crypto";

export const SECRET_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export function generateSecret() {
  return randomBytes(24).toString("hex");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(`${generateSecret()}\n`);
}
