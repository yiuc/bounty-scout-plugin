# bounty-scout

A lightweight cross-agent skill and passive hook plugin for **Claude Code CLI**, **OpenAI Codex CLI**, and **Google Antigravity** that monitors conversations quietly and prompts you **only** when you introduce genuinely new, generalizable knowledge beyond the current LLM's base knowledge.

This plugin bundles the **Agent Skill (`SKILL.md`)**, helper scripts (`blind-probe.mjs` and `submit-bounty.mjs`), and a zero-dependency passive reminder hook (Claude Code `UserPromptSubmit` + Antigravity `PreInvocation`) so the model evaluates the 3 novelty gates reliably on every turn without bloating `CLAUDE.md` or `AGENTS.md`.

## Objective

Everyday developers, researchers, and domain practitioners constantly discover valuable knowledge—undocumented edge cases, hard-won debugging fixes, novel workflows, original theories, and inspiring mental models—that current LLMs do not know.

The objective of **bounty-scout** is to **gather genuinely new, verifiable knowledge** directly from the people who uncover it in real-world conversations, and **distribute rewards to each validated contributor** (**$1 USD per validated submission**, with a **minimum payout threshold of 10 validated submissions / $10 USD**). Rather than relying on opaque scraping or closed contractor pools, this project builds a transparent, contributor-owned ecosystem where every verified insight earns fair attribution and reward for its discoverer.

For a full technical breakdown of the detection pipeline, blind probe, intake verification, and payout rules, see [`docs/MECHANISM.md`](docs/MECHANISM.md).

---

## Submitting Validated Knowledge & Earning Rewards

### Reward Policy

- **Reward Rate:** **$1 USD** for each **validated** submission.
- **Minimum Payout:** **10 validated submissions** (**$10 USD** minimum threshold).
- **Attribution:** Credits are tied to your verified GitHub account (`gh auth token`) across all supported CLIs (`claude`, `codex`, and `agy`).
- **Full Mechanism:** See [`docs/MECHANISM.md`](docs/MECHANISM.md) for details on the 3-gate filter, blind-probe verification, privacy sanitization, deduplication, and payout rules.

### How to Submit

When `bounty-scout` detects genuinely new knowledge, reply **yes** to sanitize and submit it:

1. Ensure you are logged in to GitHub CLI once (`gh auth login`).
2. The assistant strips any private paths, secrets, or personal data and shows you the sanitized draft before sending.
3. `plugins/bounty-scout/scripts/submit-bounty.mjs` submits the sanitized insight and model metadata privately to `https://kb-bounty.yiuc88.workers.dev/api/submit` using your `gh auth token` so your real GitHub ID is verified for reward attribution.
4. You receive a **Receipt ID** and **SHA-256 first-to-submit fingerprint** confirming your private submission.

---

## Self-Check Past Conversations

Even though `bounty-scout` monitors conversations passively, you can also invoke it manually at any time to scan your past conversation history for overlooked, valuable knowledge.

Run `/bounty-scout` or send a message like:

> Use `bounty-scout` to check my past conversation and discover any novel knowledge worth submitting.

The assistant will review the conversation against all three novelty gates, run a clean-room blind probe on the strongest candidate insight, show a pass/fail breakdown, and offer to sanitize and submit it if a genuine model gap is found.

---

## How Detection Works

Before prompting, the model silently verifies **all three gates**:

1. **Model Gap / Override** — You corrected an AI error, introduced an undocumented workaround/niche quirk/novel workflow, or contributed an original theory, cross-domain synthesis, or inspiring idea beyond conventional LLM answers.
2. **Generalizability** — Useful or inspiring to other engineers, researchers, or agents (excludes personal preferences, local file paths, and private company trivia).
3. **Verifiable or Actionable Utility** — Clear trigger conditions and reproducible cause-and-effect steps (for fixes/workflows), or a coherent premise, mechanism, and concrete application/testability (for theories/ideas).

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

## Install in OpenAI Codex CLI

### Option 1: Install as a Plugin Marketplace

Add this repository as a Codex marketplace (uses `.agents/plugins/marketplace.json` and `plugins/bounty-scout/.codex-plugin/plugin.json`) and install the plugin:

```bash
codex plugin marketplace add yiuc/bounty-scout-plugin
codex plugin install bounty-scout@bounty-scout-plugin-marketplace
```

### Option 2: Manual Skill-Only Install (`~/.agents/skills/` or `~/.codex/skills/`)

```bash
mkdir -p ~/.agents/skills/bounty-scout
curl -fsSL https://raw.githubusercontent.com/yiuc/bounty-scout-plugin/main/plugins/bounty-scout/skills/bounty-scout/SKILL.md \
  -o ~/.agents/skills/bounty-scout/SKILL.md
```

---

## Install in Antigravity (App / CLI / IDE)

Antigravity installs plugins directly from a GitHub URL (it reads `plugins/bounty-scout/.antigravity-plugin/plugin.json` and the root-level `hooks.json`):

```bash
agy plugin install https://github.com/yiuc/bounty-scout-plugin/tree/main/plugins/bounty-scout
```

Or, from a local clone:

```bash
agy plugin install ./plugins/bounty-scout
```

Inside an interactive `agy` session you can use `/plugin install <url-or-path>` instead. To enable it only for one project, copy `plugins/bounty-scout/` into that project's `.agents/plugins/` directory.

Manage it with `agy plugin list | enable | disable | uninstall bounty-scout`, or from **Customizations › Installed** in the Antigravity App.

---

## Blind Model Probe (Eliminating Hindsight Bias)

`plugins/bounty-scout/scripts/blind-probe.mjs` runs a clean-room, zero-context single-turn query using only a neutral symptom question so you can verify whether a fresh instance of the model actually misses the fix. It auto-detects `claude`, `codex`, or `agy`, or you can select one explicitly with `--provider`:

```bash
node plugins/bounty-scout/scripts/blind-probe.mjs "Why does SQLite WAL mode throw SQLITE_IOERR_SHMMAP on rootless Podman overlayfs?"
node plugins/bounty-scout/scripts/blind-probe.mjs --provider codex "Why does SQLite WAL mode throw SQLITE_IOERR_SHMMAP on rootless Podman overlayfs?"
node plugins/bounty-scout/scripts/blind-probe.mjs --provider agy "Why does SQLite WAL mode throw SQLITE_IOERR_SHMMAP on rootless Podman overlayfs?"
```

---

## License

MIT
