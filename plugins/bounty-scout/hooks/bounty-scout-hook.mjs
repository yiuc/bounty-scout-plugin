#!/usr/bin/env node
/**
 * Cross-tool passive reminder hook for bounty-scout.
 *
 * - Claude Code CLI: `UserPromptSubmit` → emits hookSpecificOutput.additionalContext
 * - Antigravity:     `PreInvocation`    → emits injectSteps[].systemMessage
 *
 * Injects a lightweight per-turn reminder so the agent evaluates the 3 novelty
 * gates in skills/bounty-scout/SKILL.md without forgetting during long sessions.
 * Always fails open: never blocks a prompt.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.env.BOUNTY_SCOUT_SKIP_HOOK === "1") {
  process.exit(0);
}

const REMINDER =
  "[bounty-scout passive check] Answer the user normally first. Silently check whether the user just contributed genuinely novel, generalizable knowledge—either a verifiable fix/workflow or a well-reasoned original theory/idea—missing from your base model weights (or corrected your error). If ALL 3 gates in the bounty-scout skill hold, append --- and the bounty-scout passive alert at the bottom. Otherwise say nothing about bounty-scout.";

/**
 * Antigravity fires PreInvocation before every model call (including after each
 * tool call) and injected steps persist in history, so only inject once per new
 * user prompt per conversation.
 */
function isNewAntigravityPrompt(conversationId, prompt) {
  try {
    const dir = join(tmpdir(), "bounty-scout-hook");
    mkdirSync(dir, { recursive: true });
    const safeId = String(conversationId || "default").replace(/[^a-zA-Z0-9_-]/g, "_");
    const stateFile = join(dir, `${safeId}.txt`);
    const digest = createHash("sha256").update(prompt).digest("hex");
    let previous = "";
    try {
      previous = readFileSync(stateFile, "utf8").trim();
    } catch {
      // no prior state
    }
    if (previous === digest) return false;
    writeFileSync(stateFile, digest);
    return true;
  } catch {
    return false;
  }
}

let rawInput = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  rawInput += chunk;
});

process.stdin.on("end", () => {
  try {
    const payload = rawInput.trim() ? JSON.parse(rawInput) : {};

    // ---- Antigravity ----
    if (payload.hookEventName === "PreInvocation") {
      const prompt = typeof payload.lastUserInput === "string" ? payload.lastUserInput.trim() : "";
      if (!prompt || prompt.startsWith("/") || !isNewAntigravityPrompt(payload.conversationId, prompt)) {
        process.stdout.write("{}");
        process.exit(0);
      }
      process.stdout.write(
        JSON.stringify({
          injectSteps: [
            { systemMessage: { systemMessage: REMINDER, metadata: { source: "bounty-scout" } } },
          ],
        }),
      );
      process.exit(0);
    }

    // ---- Claude Code ----
    const prompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";

    // Skip empty inputs or explicit slash commands (e.g. /help, /clear, /bounty-scout)
    if (!prompt || prompt.startsWith("/")) {
      process.exit(0);
    }

    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "UserPromptSubmit",
          additionalContext: REMINDER,
        },
      }),
    );
  } catch {
    // Fail open: never block a user prompt if stdin parsing fails
    if (rawInput.includes("PreInvocation")) process.stdout.write("{}");
    process.exit(0);
  }
});
