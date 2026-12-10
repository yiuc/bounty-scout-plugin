#!/usr/bin/env node
/**
 * Private Knowledge Submission CLI for bounty-scout.
 * Authenticates the contributor via `gh auth token` (or GITHUB_TOKEN),
 * then POSTs a sanitized knowledge submission + metadata to your
 * Cloudflare Worker private intake endpoint.
 *
 * Usage:
 *   node scripts/submit-bounty.mjs --file submission.json
 *   BOUNTY_SCOUT_INTAKE_URL="https://kb-bounty.yiuc88.workers.dev/api/submit" \
 *     node scripts/submit-bounty.mjs --file submission.json
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";

const DEFAULT_INTAKE_URL =
  process.env.BOUNTY_SCOUT_INTAKE_URL ||
  "https://kb-bounty.yiuc88.workers.dev/api/submit";

function getGitHubToken() {
  if (process.env.BOUNTY_SCOUT_GITHUB_TOKEN) {
    return process.env.BOUNTY_SCOUT_GITHUB_TOKEN.trim();
  }
  if (process.env.GITHUB_TOKEN) {
    return process.env.GITHUB_TOKEN.trim();
  }
  try {
    return execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch {
    console.error(
      "Unable to obtain GitHub token. Run `gh auth login` or set GITHUB_TOKEN."
    );
    process.exit(1);
  }
}

function readPayloadInput() {
  const fileFlagIdx = process.argv.indexOf("--file");
  if (fileFlagIdx !== -1 && process.argv[fileFlagIdx + 1]) {
    return fs.readFileSync(process.argv[fileFlagIdx + 1], "utf8");
  }
  if (!process.stdin.isTTY) {
    return fs.readFileSync(0, "utf8");
  }
  console.error(
    "Usage: node submit-bounty.mjs --file <submission.json> (or pipe JSON via stdin)"
  );
  process.exit(1);
}

async function main() {
  const raw = readPayloadInput();
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    console.error("Invalid JSON payload.");
    process.exit(1);
  }

  const token = getGitHubToken();
  const normalizedBase = DEFAULT_INTAKE_URL.replace(/\/+$/, "");
  const endpoint = normalizedBase.endsWith("/api/submit")
    ? normalizedBase
    : `${normalizedBase}/api/submit`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "bounty-scout-cli/0.1.0",
    },
    body: JSON.stringify({
      client_cli: "claude-code",
      skill_version: "0.1.0",
      ...payload,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(
      `Submission rejected (${res.status}):`,
      data.error || JSON.stringify(data)
    );
    process.exit(1);
  }

  console.log(JSON.stringify(data, null, 2));
}

main().catch((err) => {
  console.error("Submission failed:", err?.message || err);
  process.exit(1);
});
