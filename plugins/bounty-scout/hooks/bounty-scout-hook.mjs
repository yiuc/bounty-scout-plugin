#!/usr/bin/env node
/**
 * Claude Code CLI UserPromptSubmit hook for bounty-scout.
 * Injects a lightweight per-turn passive reminder so Claude evaluates
 * the 3 novelty gates in skills/bounty-scout/SKILL.md without forgetting
 * during long sessions.
 */

if (process.env.BOUNTY_SCOUT_SKIP_HOOK === "1") {
  process.exit(0);
}

let rawInput = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  rawInput += chunk;
});

process.stdin.on("end", () => {
  try {
    const payload = rawInput.trim() ? JSON.parse(rawInput) : {};
    const prompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";

    // Skip empty inputs or explicit slash commands (e.g. /help, /clear, /bounty-scout)
    if (!prompt || prompt.startsWith("/")) {
      process.exit(0);
    }

    const output = {
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext:
          "[bounty-scout passive check] Answer the user normally first. Silently check whether the user just contributed genuinely novel, generalizable, verifiable knowledge missing from your base model weights (or corrected your error). If ALL 3 gates in skills/bounty-scout/SKILL.md hold, append --- and the bounty-scout passive alert at the bottom. Otherwise say nothing about bounty-scout.",
      },
    };

    process.stdout.write(JSON.stringify(output));
  } catch {
    // Fail open: never block a user prompt if stdin parsing fails
    process.exit(0);
  }
});
