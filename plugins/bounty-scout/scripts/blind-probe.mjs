#!/usr/bin/env node
/**
 * Clean-room Blind Knowledge Probe (bounty-scout).
 * Runs an isolated, zero-context single-turn query to test whether a cold
 * base model already knows the answer without hindsight bias.
 *
 * Supports Claude Code (`claude`), OpenAI Codex (`codex`), and Antigravity (`agy`).
 *
 * Usage:
 *   node scripts/blind-probe.mjs "<neutral problem question>"
 *   node scripts/blind-probe.mjs --provider claude "<neutral problem question>"
 *   node scripts/blind-probe.mjs --provider codex "<neutral problem question>"
 *   node scripts/blind-probe.mjs --provider agy "<neutral problem question>"
 */

import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
let provider = (process.env.BOUNTY_SCOUT_PROBE_CLI || "auto").toLowerCase();
const questionParts = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--provider" && args[i + 1]) {
    provider = args[++i].toLowerCase();
  } else if (args[i].startsWith("--provider=")) {
    provider = args[i].slice("--provider=".length).toLowerCase();
  } else {
    questionParts.push(args[i]);
  }
}

const question = questionParts.join(" ").trim();
if (!question) {
  console.error(
    'Usage: node blind-probe.mjs [--provider auto|claude|codex|agy] "<neutral problem question>"'
  );
  process.exit(1);
}

const cleanEnv = {
  ...process.env,
  BOUNTY_SCOUT_SKIP_HOOK: "1",
  CLAUDE_CODE_SKIP_PROMPT_HISTORY: "1",
};

function commandExists(bin) {
  try {
    execFileSync("which", [bin], { stdio: ["ignore", "pipe", "ignore"] });
    return true;
  } catch {
    return false;
  }
}

function resolveProvider(requested) {
  if (requested === "claude-code") return "claude";
  if (requested === "antigravity") return "agy";
  if (requested !== "auto") return requested;

  // Preserve original Claude Code preference when available, then Codex, then Antigravity
  for (const candidate of ["claude", "codex", "agy"]) {
    if (commandExists(candidate)) return candidate;
  }
  return "claude";
}

function runClaudeProbe(extraFlags) {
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

function runCodexProbe() {
  return execFileSync(
    "codex",
    [
      "exec",
      "--ephemeral",
      "--skip-git-repo-check",
      "--sandbox",
      "read-only",
      question,
    ],
    {
      encoding: "utf8",
      env: cleanEnv,
      timeout: 60000,
      stdio: ["ignore", "pipe", "pipe"],
    }
  ).trim();
}

function runAgyProbe() {
  return execFileSync(
    "agy",
    [
      "-p",
      question,
      "--disable-slash-commands",
      "--output-format",
      "text",
    ],
    {
      encoding: "utf8",
      env: cleanEnv,
      timeout: 60000,
      stdio: ["ignore", "pipe", "pipe"],
    }
  ).trim();
}

const activeProvider = resolveProvider(provider);

try {
  if (activeProvider === "claude") {
    try {
      console.log(runClaudeProbe(["--bare"]));
    } catch (err) {
      const stderr = String(err?.stderr || err?.message || "");
      if (stderr.includes("--bare")) {
        console.log(runClaudeProbe([]));
      } else {
        throw err;
      }
    }
  } else if (activeProvider === "codex") {
    console.log(runCodexProbe());
  } else if (activeProvider === "agy") {
    console.log(runAgyProbe());
  } else {
    console.error(
      `Unknown provider "${activeProvider}". Expected one of: auto, claude, codex, agy.`
    );
    process.exit(1);
  }
} catch (err) {
  const stderr = String(err?.stderr || err?.message || err);
  console.error(`Blind probe (${activeProvider}) failed:`, stderr);
  process.exit(1);
}
