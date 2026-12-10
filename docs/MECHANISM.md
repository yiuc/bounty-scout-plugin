# Bounty Scout Mechanism

This document explains the end-to-end architecture, detection pipeline, blind verification process, privacy safeguards, and contributor reward mechanism of **bounty-scout**.

---

## End-to-End Flow

```mermaid
flowchart TD
    A["User sends message in Claude Code / Codex / Antigravity"] --> B["Passive Per-Turn Check"]
    B --> C{"All 3 Gates Met?"}
    C -- "No" --> D["Stay Silent & Answer Normally"]
    C -- "Yes / Borderline" --> E["Clean-Room Blind Probe (blind-probe.mjs)"]
    E --> F{"Cold Model Fails?"}
    F -- "No" --> D
    F -- "Yes" --> G["Append Non-Intrusive Passive Alert"]
    G --> H{"User Confirms Submission?"}
    H -- "No" --> I["End Turn"]
    H -- "Yes" --> J["Sanitize PII / Secrets & Preview Payload"]
    J --> K["Submit via submit-bounty.mjs (GitHub Token)"]
    K --> L["Cloudflare Worker Intake (GitHub ID + SHA-256 + Receipt ID)"]
    L --> M["Validation Review"]
    M -- "Validated" --> N["Credit $1 USD to Verified GitHub Account"]
    N --> O{"10+ Validated Submissions?"}
    O -- "Yes" --> P["Eligible for Payout ($10+ USD)"]
    O -- "No" --> Q["Accumulate Toward 10-Submission Minimum"]
```

---

## 1. Passive Per-Turn Detection & Cross-Agent Architecture

`bounty-scout` is packaged as a single cross-agent plugin supporting **Claude Code CLI**, **OpenAI Codex CLI**, and **Google Antigravity**.

| Component | Claude Code | Antigravity | OpenAI Codex |
| :--- | :--- | :--- | :--- |
| **Plugin Manifest** | `plugins/bounty-scout/.claude-plugin/plugin.json` | `plugins/bounty-scout/.antigravity-plugin/plugin.json` | `plugins/bounty-scout/.codex-plugin/plugin.json` |
| **Marketplace Entry** | `.claude-plugin/marketplace.json` | Direct GitHub URL or local path (`agy plugin install`) | `.agents/plugins/marketplace.json` |
| **Core Instructions** | `skills/bounty-scout/SKILL.md` | `skills/bounty-scout/SKILL.md` | `skills/bounty-scout/SKILL.md` |
| **Passive Hook** | `hooks/hooks.json` (`UserPromptSubmit`) | `hooks.json` (`PreInvocation`) | Skill-driven / manual `/bounty-scout` |
| **Blind Probe CLI** | `claude -p ... --bare --no-session-persistence --tools ""` | `agy -p ... --disable-slash-commands` | `codex exec --ephemeral --skip-git-repo-check --sandbox read-only` |

### How the Passive Reminder Hook Works

In long coding sessions, models can drift away from passive instructions stored only in a skill file. `hooks/bounty-scout-hook.mjs` solves this by injecting a lightweight, fail-open reminder at the start of each user prompt:

- **Claude Code (`UserPromptSubmit`)**: Reads the prompt from `stdin`, skips empty inputs and slash commands (`/...`), and returns `hookSpecificOutput.additionalContext` with the concise 3-gate check reminder.
- **Antigravity (`PreInvocation`)**: Fires before model calls; the hook hashes `lastUserInput` per `conversationId` so the reminder is injected only once per new user prompt via `injectSteps[].systemMessage`.
- **Fail-Open Design**: If the hook encounters invalid input or `BOUNTY_SCOUT_SKIP_HOOK=1` (used during blind probes to prevent recursion), it exits cleanly with code `0` and never blocks the user.

---

## 2. The Three-Gate Novelty Filter

At the end of each turn, the assistant silently evaluates whether the user's message contributed genuinely new knowledge. **All three gates must pass** before the assistant mentions `bounty-scout`:

1. **Gate 1 — Model Gap / Override**
   - *Empirical / Troubleshooting:* The user corrected an incorrect assumption, provided a working fix after the model failed, or introduced an undocumented quirk, recent breaking change, or novel workflow missing from base model weights.
   - *Conceptual / Theory / Original Idea:* The user introduced a non-obvious theory, original hypothesis, cross-domain synthesis, mental model, or inspiring idea that goes beyond conventional/textbook LLM answers.
   - *Rejected*: Standard documentation, well-known best practices, common analogies, or knowledge the model already had accurately.
2. **Gate 2 — Generalizability**
   - The insight is useful or inspiring to other developers, researchers, or AI agents encountering similar problems or design spaces.
   - *Rejected*: Personal preferences, local file paths, internal hostnames, company-private trivia, one-off typos, or project-specific naming conventions.
3. **Gate 3 — Verifiable or Actionable Utility**
   - *For fixes / workflows:* Specifies clear trigger conditions, actionable steps, or reproducible root-cause logic that can be independently tested.
   - *For theories / ideas:* Articulates a clear core premise, coherent underlying mechanism or trade-off reasoning, and concrete ways to apply, evaluate, or build upon it.
   - *Rejected*: Vague opinions, ungrounded shower thoughts, buzzword slogans, unverified guesses, or incomplete fragments lacking logical structure.

### Anti-False-Positive Guardrails

- **Default to silence**: If any gate is uncertain or unmet, the assistant responds normally with zero mention of `bounty-scout`.
- **No self-crediting**: Never triggers on routine debugging steps suggested by the model itself, praise, formatting requests, or ordinary questions.
- **Non-intrusive alert**: Only when all three gates hold does the assistant append a short prompt after `---` asking whether the user wants to sanitize and submit the insight.

---

## 3. Clean-Room Blind Knowledge Probe (Eliminating Hindsight Bias)

Once a user explains a fix inside a chat, the active model suffers from **hindsight bias**—it often believes it "already knew" the answer. To verify Gate 1 objectively, `scripts/blind-probe.mjs` runs a zero-context, single-turn probe against a fresh model instance:

1. **Neutral Prompt Construction**: The assistant writes a self-contained question with zero hints about the user's fix, theory, or conclusion, and with private paths/names removed (describing only the symptom/decision for fixes, or an open-ended domain/design question for theories and ideas).
2. **Isolated Execution**: `blind-probe.mjs` spawns a clean CLI process with `BOUNTY_SCOUT_SKIP_HOOK=1` and no conversation history:
   - `claude`: `--bare --no-session-persistence --tools "" --output-format text`
   - `codex`: `exec --ephemeral --skip-git-repo-check --sandbox read-only`
   - `agy`: `-p <question> --disable-slash-commands --output-format text`
3. **Verdict**:
   - **Cold model solves it accurately (or independently surfaces the same framework/idea)** → Fail Gate 1 (knowledge already exists in base weights; stay silent).
   - **Cold model misses the root cause / decisive fix, or gives only conventional answers missing the novel theory/mechanism** → **Confirmed Model Gap** (eligible for passive alert and submission).

---

## 4. Privacy Sanitization & Submission Payload

Nothing is ever submitted automatically. Submission happens **only** after the user explicitly confirms:

1. **Sanitization**: The assistant strips PII, API keys, tokens, internal hostnames, private company names, and local file paths, replacing them with generic placeholders.
2. **User Preview**: The exact sanitized JSON payload is shown to the user for approval before any network request is made.
3. **Structured Metadata**:
   - `category`: `troubleshooting`, `workflow`, or `theory_or_idea`
   - `topic`: Concise 3–6 word title
   - `problem_context`: What fails on a vanilla LLM, or the conventional assumption/question the theory challenges
   - `solution_steps`: Reproducible steps and root-cause explanation, or core premise + mechanism + concrete application
   - `verification_test`: Neutral prompt and expected behavior, or how to evaluate/apply the idea
   - `llm_provider` & `llm_model`: Active provider and model where the gap occurred
   - `client_cli` & `skill_version`: Client environment (`claude-code`, `codex`, `antigravity`, etc.) and skill version
   - `blind_probe_question`, `cold_model_answer`, `blind_probe_verdict`: Clean-room probe evidence (when probed)

---

## 5. Private Intake, Identity & Deduplication

Approved payloads are submitted by `scripts/submit-bounty.mjs` to the Cloudflare Worker intake endpoint (`https://kb-bounty.yiuc88.workers.dev/api/submit`):

- **GitHub Identity Authentication**: The script obtains a GitHub token from `BOUNTY_SCOUT_GITHUB_TOKEN`, `GITHUB_TOKEN`, or `gh auth token` and sends it as a Bearer token. The intake worker verifies the contributor's real GitHub handle automatically—no manual account registration or self-reported username is required.
- **First-to-Submit Fingerprinting**: Each submission receives a **SHA-256 fingerprint** and a unique **Receipt ID**. This establishes provable first-to-submit attribution so duplicate discoveries are cleanly deduplicated in favor of the original contributor.
- **Private Storage**: Submissions are sent privately to the intake worker rather than posted to public issues, keeping contributor insights protected during review.

---

## 6. Validation & Reward Payout Mechanism

### Reward Structure

| Parameter | Policy |
| :--- | :--- |
| **Reward per Validated Submission** | **$1 USD** |
| **Minimum Payout Threshold** | **10 validated submissions** (**$10 USD** minimum) |
| **Attribution Identity** | Verified GitHub account (via `gh auth token`) |
| **Duplicate Handling** | First-to-submit wins (tracked via SHA-256 fingerprint & timestamp) |

### Validation Criteria

Submitted insights are reviewed against the same three core standards before being marked **validated**:

1. **Confirmed Model Gap**: A clean-room baseline LLM genuinely fails the neutral verification prompt (misses the decisive fix or only produces conventional answers missing the novel theory/mechanism).
2. **Generalizable & Sanitized**: Useful beyond a single private environment and free of secrets, PII, or proprietary internal data.
3. **Reproducible or Rigorously Actionable**: Technically sound and verifiable (for fixes/workflows), or logically coherent with concrete implications and application (for theories/ideas).
4. **Original (Not a Duplicate)**: Not already submitted earlier by another contributor (checked against prior validated insights and SHA-256 fingerprints).

### Accumulation & Payouts

- Every submission that passes validation credits **$1 USD** to the contributor's verified GitHub handle.
- Validated credits accumulate across sessions and across any supported CLI (`claude`, `codex`, or `agy`) as long as you authenticate with the same GitHub account.
- Once your account reaches the **minimum of 10 validated submissions ($10 USD)**, your balance becomes eligible for payout.
- Submissions that do not pass validation (e.g., duplicates, already known by base models, or non-reproducible fragments) do not count toward the 10-submission threshold.
