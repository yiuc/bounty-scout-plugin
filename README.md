# bounty-scout

A lightweight **Claude Code CLI** skill and passive hook plugin that monitors conversations quietly and prompts you **only** when you introduce genuinely new, generalizable knowledge beyond the current LLM's base knowledge.

This plugin bundles both the **Agent Skill (`SKILL.md`)** and a lightweight zero-dependency **`UserPromptSubmit` hook** so Claude evaluates the 3 novelty gates reliably on every turn without bloating `CLAUDE.md`.

## Objective

Everyday developers, researchers, and domain practitioners constantly discover valuable knowledge—undocumented edge cases, hard-won debugging fixes, and novel workflows—that current LLMs do not know.

The objective of **bounty-scout** is to **gather genuinely new, verifiable knowledge** directly from the people who uncover it in real-world conversations, and **distribute rewards to each validated contributor**. Rather than relying on opaque scraping or closed contractor pools, this project builds a transparent, contributor-owned ecosystem where every verified insight earns fair attribution and reward for its discoverer.

## How Detection Works

Before prompting, the model silently verifies **all three gates**:

1. **Model Gap / Override** — You corrected an AI error or introduced an undocumented workaround, niche quirk, or novel framework outside standard pre-training.
2. **Generalizability** — Useful to other engineers or agents (excludes personal preferences, local file paths, and private company trivia).
3. **Verifiable Utility** — Clear trigger conditions and reproducible cause-and-effect steps.

If any gate fails, the assistant stays completely silent about `bounty-scout`.

---

## Install in Claude Code CLI

### Option 1: Install Directly from GitHub (Recommended)

Inside an active `claude` CLI session, add this repository as a marketplace and install the plugin:

```bash
/plugin marketplace add yiuc/bounty-scout-plugin
/plugin install bounty-scout@bounty-scout-plugin-marketplace
```

To enable the plugin for everyone on a shared project repository:

```bash
/plugin install bounty-scout@bounty-scout-plugin-marketplace --scope project
```

### Option 2: Manual Skill-Only Install (`~/.claude/skills/`)

```bash
mkdir -p ~/.claude/skills/bounty-scout
curl -fsSL https://raw.githubusercontent.com/yiuc/bounty-scout-plugin/main/plugins/bounty-scout/skills/bounty-scout/SKILL.md \
  -o ~/.claude/skills/bounty-scout/SKILL.md
```

---

## Blind Model Probe (Eliminating Hindsight Bias)

`plugins/bounty-scout/scripts/blind-probe.mjs` runs a clean-room, zero-context `claude -p` query (`--bare --no-session-persistence --tools ""`) using only a neutral symptom question so you can verify whether a fresh instance of the model actually misses the fix.

```bash
node plugins/bounty-scout/scripts/blind-probe.mjs "Why does SQLite WAL mode throw SQLITE_IOERR_SHMMAP on rootless Podman overlayfs?"
```

---

## Submitting Validated Knowledge & Earning Rewards

When `bounty-scout` detects genuinely new knowledge, reply **yes** to sanitize and submit it:

1. Ensure you are logged in to GitHub CLI once (`gh auth login`).
2. Claude strips any private paths, secrets, or personal data and shows you the sanitized draft before sending.
3. `plugins/bounty-scout/scripts/submit-bounty.mjs` submits the sanitized insight and model metadata privately to `https://kb-bounty.yiuc88.workers.dev/api/submit` using your `gh auth token` so your real GitHub ID is verified for reward attribution.
4. You receive a **Receipt ID** and **SHA-256 first-to-submit fingerprint** confirming your private submission.

## License

MIT
