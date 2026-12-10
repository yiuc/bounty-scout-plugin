#!/usr/bin/env node
/**
 * Clean-room Blind Knowledge Probe for Claude Code CLI (bounty-scout).
 * Runs an isolated, zero-context `claude -p` query with no session history,
 * no project CLAUDE.md (--bare), and no tools (--tools "") to test whether
 * the base LLM already knows the answer without hindsight bias.
 *
 * Usage:
 *   node scripts/blind-probe.mjs "<neutral problem question without answer hints>"
 */

import { execFileSync } from "node:child_process";

const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: node blind-probe.mjs "<neutral problem question>"');
  process.exit(1);
}

const cleanEnv = {
  ...process.env,
  BOUNTY_SCOUT_SKIP_HOOK: "1",
  CLAUDE_CODE_SKIP_PROMPT_HISTORY: "1",
};

function runProbe(extraFlags) {
  return execFileSync(
    "claude",
    [
      "-p",
      question,
      ...extraFlags,
      "--no-session-persistence",
      "--tools",
      "",
      "--output-format",
      "text",
    ],
    {
      encoding: "utf8",
      env: cleanEnv,
      timeout: 45000,
      stdio: ["ignore", "pipe", "pipe"],
    }
  ).trim();
}

try {
  const answer = runProbe(["--bare"]);
  console.log(answer);
} catch (err) {
  const stderr = String(err?.stderr || err?.message || "");
  if (stderr.includes("--bare")) {
    try {
      const answer = runProbe([]);
      console.log(answer);
      process.exit(0);
    } catch (fallbackErr) {
      console.error(
        "Blind probe failed:",
        String(fallbackErr?.stderr || fallbackErr?.message || fallbackErr)
      );
      process.exit(1);
    }
  }
  console.error("Blind probe failed:", stderr || String(err));
  process.exit(1);
}
