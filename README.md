<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/hero-light.png">
  <img src=".github/assets/hero-dark.png" width="100%" alt="Claude Skills Library: a skills library that shows its work. Each skill climbs a four-rung proof ladder: validated, structured, specified, proven.">
</picture>

<div align="center">

# Claude Skills Library

### 151 Agent Skills for every skills-aware runtime, and 9 enforcement packs for Claude Code

Skills teach an agent a domain. Packs make the agent go through the gate. This library ships both, with provenance pinned to commits, counts that check themselves in CI, and
hooks that block "done" until the evidence exists.

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](LICENSE)
[![skills.sh](https://skills.sh/b/frankxai/claude-skills-library)](https://skills.sh/frankxai/claude-skills-library)
[![Skills](https://img.shields.io/badge/skills-151-blue.svg)](docs/CATALOG.md)
[![Packs](https://img.shields.io/badge/packs-9-06b6d4.svg)](#packs-skills-that-enforce)
[![Runtimes](https://img.shields.io/badge/runtimes-6-blueviolet.svg)](#works-with-six-runtimes)
[![Validate](https://github.com/frankxai/claude-skills-library/actions/workflows/validate.yml/badge.svg)](https://github.com/frankxai/claude-skills-library/actions/workflows/validate.yml)
[![Pack tests](https://github.com/frankxai/claude-skills-library/actions/workflows/pack-tests.yml/badge.svg)](https://github.com/frankxai/claude-skills-library/actions/workflows/pack-tests.yml)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[**Install**](#install) · [**skills.sh**](https://skills.sh/frankxai/claude-skills-library) · [**Proof**](#the-proof-ladder) · [**Packs**](#packs-skills-that-enforce) · [**Catalog**](docs/CATALOG.md) · [**Free Builder Atlas**](https://whop.com/starlight-intelligence/) · [**Web hub**](https://www.frankx.ai/skills) · [**Strategy**](docs/STRATEGY.md) · [**Contribute**](CONTRIBUTING.md) · [**FAQ**](#faq)

**[Get the Free AI Builder Atlas & Eval Starter on Whop (€0)](https://whop.com/starlight-intelligence/)** · **[Subscribe to the Waitlist](https://www.frankx.ai/waitlist?utm_source=github&utm_medium=readme&utm_campaign=claude-skills-library)**

</div>

---

## Skills Eval Kit: check your own skills

Free, offline static checks for any folder of `SKILL.md` files: frontmatter, trigger-description quality and overlap, size, secret patterns and broken references. Node only, no dependencies, no model calls. Scanning the 148 skills below took 0.2 seconds on our run.

```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library.git
node claude-skills-library/packs/skills-eval-kit/bin/skills-eval.mjs ~/.claude/skills
open skills-eval-report.html
```

```text
skills-eval-kit 0.1.0: 148 skill(s) in free-skills
CHECK    SEVERITY SKILLS HITS  TITLE
TRG005   warn     3      4     Description overlaps another skill
SIZE001  warn     13     13    SKILL.md body over 500 lines
REF002   warn     8      12    Mentioned bundled file does not exist
...
pass 119 · warn 29 · fail 0 · 0 error(s), 42 warning(s), 93 note(s)
```

That is this repo's own `free-skills/`, unedited ([full demo](packs/skills-eval-kit/demo/SUMMARY.md), [HTML report](packs/skills-eval-kit/demo/free-skills/skills-eval-report.html)). It checks how a skill is written, not whether it works; [the kit README](packs/skills-eval-kit/README.md) compares it with `claude plugin eval` and skill-creator.

Want paid packs that ship with recorded evals? [Join the Starlight waitlist](https://www.frankx.ai/waitlist?intent=claude-skills-library&utm_source=github&utm_medium=readme&utm_campaign=skills-eval-kit).

---

## Install

Three ways in. Pick one.

**Not on Claude Code?** Paths 2 and 3 are portable. The six runtime adapters — including the
per-skill MCP wrap for Codex, the template for Gemini CLI and the convert step for Cursor —
are documented in [Works with six runtimes](#works-with-six-runtimes). Use this section only
for the command; use that one for what your runtime needs around it.

```text
# 1. Claude Code plugin — auto-updating, skills discovered on their own
/plugin marketplace add frankxai/claude-skills-library
/plugin install agent-skills-library@claude-skills-library

# or only the ten skills that carry eval cases (seven have a recorded verdict)
/plugin install skills-with-evals@claude-skills-library
```

> **Installed this as `claude-skills-library`?** The plugin is now `agent-skills-library`, because Claude Code
> reserves plugin names that start with `claude-`. The marketplace and this repository keep their names.
> On Claude Code 2.1.193 or later, run `/plugin marketplace update claude-skills-library` and start a new
> session; your install moves to the new name. On an older version, run
> `/plugin install agent-skills-library@claude-skills-library`, then
> `/plugin uninstall claude-skills-library@claude-skills-library`. Skills you call by full name change
> prefix, for example `/agent-skills-library:mcp-architecture`.

```bash
# 2. skills.sh — the top-level skills, individual skills, or a curated lane
#    (the skills nested under anthropic/, creative/ and technical/ come via the plugin or a clone)
npx skills add frankxai/claude-skills-library --list
npx skills add frankxai/claude-skills-library
npx skills add frankxai/claude-skills-library --skill mcp-architecture
npx skills add frankxai/claude-skills-library --skill agent-hygiene
npx skills add frankxai/claude-skills-library --skill nextjs-expert
npx skills add frankxai/claude-skills-library -a claude-code -y
npx skills add frankxai/claude-skills-library -a codex -y
npx skills add frankxai/skills            # AI architects: MCP, orchestration, model routing
npx skills add frankxai/creator-skills    # creators: video, music, images, brand voice
```

Every top-level skill also has its own row on the **[skills.sh listing](https://skills.sh/frankxai/claude-skills-library)**.

> **Free companion front door (Whop):** After running `npx skills add`, grab the free **AI Builder Atlas & Eval Starter** (€0, operated by Starlight Intelligence) on **[whop.com/starlight-intelligence](https://whop.com/starlight-intelligence/)** for the multi-harness starter atlas, eval rubric templates, and release notes.

```bash
# 3. Clone and copy only what you want
git clone https://github.com/frankxai/claude-skills-library.git ~/claude-skills-library
mkdir -p ~/.claude/skills
cp -r ~/claude-skills-library/free-skills/mcp-architecture ~/.claude/skills/   # one
cp -r ~/claude-skills-library/free-skills/* ~/.claude/skills/                  # all
```

Some skills are namespaced (`free-skills/anthropic/pdf`). Copy the folder that directly contains the
`SKILL.md`. Restart Claude Code and the skills are discovered.

**Then work.** Skills fire on their own from their `description`, or you name one:

```text
"Design an MCP server with the mcp-architecture skill."
"Review this PR with the github-code-review skill."
"Run the verification-quality skill before you call this done."
```

---

## The proof ladder

Every skill states how far it has been proven, and the rung is read from what its folder contains,
never from a label someone typed. The catalog site shows the rung on every skill, and
[`scripts/check_counts.py`](scripts/check_counts.py) fails the build when this table drifts from the tree.

| Rung | What earns it | Skills |
|---|---|---:|
| **Validated** | Frontmatter, name and structure pass `validate_skills.py` | 151 |
| **Structured** | Validated, and ships `references/` or `scripts/`, loaded only when the skill fires | 59 |
| **Specified** | Structured, and ships an eval suite: cases that say what the skill must and must not do | 18 |
| **Proven** | Specified, and ships a recorded eval run with a pass rate | 0 |

Rungs are earned in order, so each count is the skills at that rung or above. 33 skills ship eval
cases in their own folder; 15 of those have no `references/` or `scripts/` and stay at Validated
until they do. 5 more have a suite only inside a pack, which makes the 38 quoted further down; the
ladder reads the skill's own folder, so it does not count those five.

The last row is the honest one. Recorded runs in skill folders are the next rung, and the
[strategy](docs/STRATEGY.md) puts them ahead of adding more skills.

---

## Where to start

Open front doors right now:

- [AI Builder Atlas & Eval Starter (free on Whop)](https://whop.com/starlight-intelligence/): €0 Starlight Intelligence front door with the starter builder atlas, eval rubric templates, and release notes.
- [Operator lab waitlist](https://www.frankx.ai/community?utm_source=github&utm_medium=readme&utm_campaign=claude-skills-library#operator-lab): join the operator lab waitlist on the community page.
- [Starlight playbooks](https://starlightintelligence.ai/playbooks?utm_source=github&utm_medium=readme&utm_campaign=claude-skills-library): inspect multi-skill agent playbooks and adoption paths.
- [Blueprint request access](https://www.agenticincome.ai/offers/blueprint#request-access): request access to the Blueprint.
- [Build your own retrieval memory](https://github.com/AI-Architect-Academy/track-01-memory-that-holds): a free 90-minute track with no API key. You finish with working retrieval, citations, and a refusal path that `node check.mjs` verifies.

For the skills themselves, see [the skill ranking](docs/SKILL-RANKING-2026-11.md) for which ones are best formed today.

> [!TIP]
> **Free before you pay.** Six free assets sit beside the paid packs and none is a teaser: a worked
> revenue loop with its arithmetic and a 30-day kill criterion, a real claims audit against a live
> page with file and line numbers, three prompt patterns that survive regeneration, one complete
> business pack, and the MIT open-core plugin kernel.
> **[Start with one](https://www.agenticincome.ai/offers).**

> [!IMPORTANT]
> **Skills that ship with their evals.** Ten skills from this library are packaged with their eval
> cases, a no-plugin baseline and the recorded output of the first run:
> [`packs/skills-with-evals`](packs/skills-with-evals). Seven received a verdict; none passed the
> verdict rule. [The results](packs/skills-with-evals/RESULTS.md) say why, case by case. If you would pay for
> skills that arrive with a passing record, say which one should be rerun first and what that is worth
> to you: **[join the eval-pack list](https://www.frankx.ai/waitlist?intent=claude-skills-library&utm_source=github&utm_medium=readme&utm_campaign=claude-skills-library)**.
> Two steps, every question skippable. Founding members name the next skill to be evaluated, and the [eval priority thread](https://github.com/frankxai/claude-skills-library/discussions/130) is open to everyone.

---

## What is here

Two layers. The first is what every skills repo has. The second is where this library spends its effort.

| Layer | What it is | Where |
|---|---|---|
| **Skills** | 151 self-contained `SKILL.md` folders. Spec-validated frontmatter, trigger-rich descriptions, deep guidance in `references/` loaded only on use. | [`free-skills/`](free-skills) · [catalog](docs/CATALOG.md) |
| **Packs** | 9 installable contracts. Each bundles the skills for one kind of work with whatever enforcement it has: hooks, CI scripts, drift checks, or templates. The packs table below says which. | [`packs/`](packs) |

A skill is loaded when the task matches its description. That makes it *available*, not *mandatory*.
A pack adds what turns a suggestion into a default, and the mechanism differs by pack.
`web-excellence` installs three hooks: a `SessionStart` note, a `PreToolUse` reminder on the first UI
edit, and a `Stop` hook that blocks once if UI changed with no audit, each shipped with the test that
proves it cannot be satisfied by its own reminder text. `estate-guard` installs a `PreToolUse` gate
that denies the hard stops and a taint hook for fetched content. `routine-contract` ships a CI
workflow and a digest primitive that fails the run when nothing durable was written, for each routine
you wire to it.
`risk-classifier` ships a fail-closed classifier script for you to wire into CI. `agent-infrastructure`
installs skills and checks installed copies against canon. `film-excellence` installs a skill and
templates and is advisory.

---

## Packs: skills that enforce

Installed into 19 repositories across the FrankX, Starlight, and Arcanea estate as of 2026-10-09.
Re-run an installer to upgrade. `web-excellence`, `routine-contract` and `agent-infrastructure` set an installed skill that differs aside under `.claude/skills/.replaced/<name>.<timestamp>/` and never overwrite an earlier set-aside; `agent-hygiene` sets it aside under `.claude/skills/.replaced/<name>/` and keeps only the most recent copy; `estate-guard` and `film-excellence` overwrite their skill in place. Commit a customised copy before re-running any of the last three. All but `risk-classifier` accept `--dry-run` to show the diff first.

| Pack | What it gates | Enforced by |
|---|---|---|
| [`web-excellence`](packs/web-excellence) | Website and web-design work. Sequences a live Vercel Web Interface Guidelines audit, motion review, Core Web Vitals, and before/after screenshots at 375 / 768 / 1440. "Done" needs evidence, never a self-assigned score. | 11 vendored skills pinned to upstream commits (Vercel, Emil Kowalski, nextlevelbuilder, arvindrk, Leonxlnx), 3 native skills, 3 hooks, 18 tests |
| [`agent-hygiene`](packs/agent-hygiene) | The agentic surface's own quality: agent definitions, skills, commands, `AGENTS.md`, `CLAUDE.md`. One skill states the bar (the estate guardrails, the agent-file contract, model and effort routing); a linter ratchets it on every PR that touches such a file; a Stop hook requires each hand-back after a change to end with a `Verified:` line naming a command that actually ran. | Skill, 17-check linter, PR workflow, 1 hook, 90 tests |
| [`estate-guard`](packs/estate-guard) | The agentic surface: workflows, hooks, settings, MCP configs, skills, API routes. Denies force-push to main, recursive deletes, `curl \| sh`, permission bypass. Marks instruction-shaped text in fetched or MCP output as data. | Scanner, 3 hooks, weekly CI, severity-triaged fix patterns |
| [`agent-infrastructure`](packs/agent-infrastructure) | The multi-agent operational layer: swarm orchestration, hive-mind, ReasoningBank memory, hooks, stream chaining, verification, skill tooling. Nine skills that drifted into 2 to 4 divergent copies across five repos now have one canonical source. | Manifest plus installer over `free-skills/`, content hashes, drift check |
| [`risk-classifier`](packs/risk-classifier) | PR readiness. Classifies every changed file against eight risk classes. Unknown fails closed. Secret-shaped content anywhere fails closed. | CI script, `classes.json`, tests |
| [`routine-contract`](packs/routine-contract) | Scheduled agents. Once a routine is wired to the digest primitive, it cannot report `SUCCEEDED` while committing nothing: preflight proves the output sink exists, the primitive exits non-zero if it could not persist, and the drift detector catches a routine that stopped reporting. The installer puts the pieces in place; you enumerate the routines and point each at the primitive. | Skill, digest script, fleet drift detector, daily CI, 12 tests |
| [`film-excellence`](packs/film-excellence) | Narrative film and short-form video. Doctrine, dialogue tells that mark machine writing, token contract, crew chairs, eight-stage pipeline. The film counterpart to `web-excellence`. | Native skill, templates, design and taste contracts |
| [`education-editorial-community`](packs/education-editorial-community) | Academy curricula, publication editorial standards, and community platform governance. Bundles four coordinated skill families and four flagship playbooks (`academy-builder`, `editorial-intelligence`, `community-builder`, `learning-creative-director`). | 17 curated skills, pinned external `SOURCES.md`, Apache-2.0/MIT `NOTICE`, low-token `ROUTING.md`, binary CSV rubric |

```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library /tmp/csl
/tmp/csl/packs/web-excellence/install.sh "$PWD"
/tmp/csl/packs/estate-guard/install.sh "$PWD"
```

Then one line in the repo's `CLAUDE.md`: *Website / web-design work goes through the `web-release-gate` skill first.*

---

## Why this library

Three large skills repositories set the bar, each on a different axis.
[mattpocock/skills](https://github.com/mattpocock/skills) writes every skill as the fix for a named
failure mode. [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) ends every skill
with evidence requirements and a table of the excuses agents use to skip steps.
[garrytan/gstack](https://github.com/garrytan/gstack) publishes its evals, wins and losses, and
deletes the skills that lose.

This library's bet is on what sits around the skill text, because an agent can read a rule and still
skip it: a hook that blocks once when the audit is missing, a count the build checks against the
tree, a pin that says where a vendored skill came from and whether it has moved upstream since.

| | Most skills repos | This library |
|---|---|---|
| Skill format | `SKILL.md` | `SKILL.md`, validated in CI for frontmatter, name, description length, filename |
| Provenance | Copied | Third-party skills in the packs are pinned to an upstream commit and re-syncable, with the upstream license beside each of the eleven (`web-design-guidelines` carries the upstream's README licence declaration and commit, since that repository ships no LICENSE file). The Anthropic reference skills under `free-skills/anthropic/` carry their licenses but not yet pins; closing that is bet 3 in the strategy |
| Enforcement | Advisory | Hooks that block once without an audit, each with a test |
| Counts | Hand-maintained | The README's skill total, pack total, and per-category counts are checked against the tree; a mismatch fails the build |
| Inbound work | Paste it in | A four-gate absorption contract (license, provenance, distinctness, attestation) that refuses rather than warns |
| Scheduled agents | "Report your findings" | A digest primitive that fails the run if nothing durable was written |

The honest gap on our side: **evals**. All 151 in this library read well. 38 now ship an eval
suite, and ten of those are packaged in [`packs/skills-with-evals`](packs/skills-with-evals) with the
record of one run against a no-plugin baseline. Seven reached a verdict before the cost ceiling
stopped it, one finished only its no-trigger case, and two never started. Of the seven,
none passed: two showed lift but timed out, two added nothing over a baseline that already knew
the material, one never fired, and two had cases that assumed files the sandbox did not have. A case
file is a claim about behaviour, not evidence of it, and the catalog counts suites rather than
verdicts. Rerunning the fixed cases with a judge from a second provider, and publishing where they
still fail, is the first bet in [`docs/STRATEGY.md`](docs/STRATEGY.md).

---

## Skill categories

Counts are the groupings in [`docs/CATALOG.md`](docs/CATALOG.md), regenerated from the tree by
[`scripts/generate_catalog.py`](scripts/generate_catalog.py). **151 skills** across 11 categories.

| Category | Count | Examples |
|---|---:|---|
| **AI agents and orchestration** | 22 | `agent-hygiene`, `agentic-orchestration`, `agentic-web-readiness`, `agentic-diagnostic-lead-magnets`, `v-swarm` |
| **AI frameworks, MCP and SDKs** | 14 | `mcp-architecture`, `webmcp-browser-tools`, `mcp-builder`, `openai-agentkit`, `langgraph-patterns` |
| **Oracle and cloud** | 9 | `oracle-ai-architect`, `oracle-database-expert`, `oci-services-expert`, `multi-cloud-ai-architecture` |
| **Web, frontend and animation** | 15 | `nextjs-expert`, `nextjs-shadcn-registry-architect`, `ui-ux-design-expert`, `tailwind`, `gsap` |
| **Engineering workflow and GitHub** | 10 | `github-code-review`, `performance-analysis`, `verification-quality`, `hooks-automation` |
| **Content, writing and brand** | 16 | `brand-voice`, `brand-voice-calibration`, `autonomous-brand-org-ops`, `book-publishing`, `social-media-strategy` |
| **Creative and media production** | 22 | `suno-ai-mastery`, `video-production-workflow`, `hyperframes-media`, `higgsfield-soul-id` |
| **Mind, body and philosophy** | 5 | `greek-philosopher`, `spartan-warrior`, `gym-training-expert`, `health-nutrition-expert` |
| **Documents and productivity** | 6 | `pdf`, `docx`, `pptx`, `xlsx`, `product-management-expert`, `webapp-testing` |
| **Meta and library** | 1 | `contribute-catalog` |
| **Other** | 31 | `academy-builder`, `editorial-intelligence`, `community-builder`, `learning-creative-director`, `cinematic-refero-webdesign` |

Browse the **[full catalog](docs/CATALOG.md)**, or the generated site at [`docs/index.html`](docs/index.html).

---

## A few to start with

| Skill | Why you would reach for it |
|---|---|
| [`mcp-architecture`](free-skills/mcp-architecture/SKILL.md) | Design an MCP server's resources, tools, prompts, and security from first principles |
| [`ai-architect-review`](free-skills/ai-architect-review/SKILL.md) | Review any system that calls a language model: agent loops, retrieval paths, tool surfaces |
| [`nextjs-expert`](free-skills/nextjs-expert/SKILL.md) | App Router, server/client boundaries, caching, and the production gotchas that bite |
| [`github-code-review`](free-skills/github-code-review/SKILL.md) | Turn a raw diff into a correctness, security, and style review with actionable comments |
| [`model-routing`](free-skills/model-routing/SKILL.md) | Route a task to the cheapest model that can do it well, with the rules written down |
| [`oracle-database-expert`](free-skills/oracle-database-expert/SKILL.md) | Oracle 23ai, Autonomous DB, AI Vector Search, SQL and PL/SQL tuning, HA |
| [`suno-ai-mastery`](free-skills/suno-ai-mastery/SKILL.md) | Prompt-engineer commercial-quality music with Suno v4.5+ |
| [`loop-designer`](free-skills/loop-designer/SKILL.md) | Compile a goal into a file-backed agent loop any coding agent can run unattended |
| [`greek-philosopher`](free-skills/greek-philosopher/SKILL.md) | Socratic questioning and a Stoic read on a hard decision |

---

## How the pieces fit

```mermaid
flowchart LR
    SIS["Starlight Intelligence System<br/>substrate: memory, agents, SIP"] --> ACOS["Agentic Creator OS<br/>canonical skill source"]
    ACOS -->|"mirror the strongest"| LIB["claude-skills-library<br/>148 skills · 9 packs"]
    UP["Upstreams<br/>Vercel · Emil Kowalski · Anthropic · ..."] -->|"pinned, licensed, drift-checked"| LIB
    LIB -->|"/plugin · npx skills add · cp"| CC["Claude Code"]
    LIB -->|"runtimes/"| RT["Cursor · Codex · Gemini CLI<br/>OpenCode · Antigravity"]
    LIB -->|"packs/*/install.sh"| REPOS["19 estate repos<br/>hooks + CI + tests"]
```

Starlight is the substrate. ACOS is where skills are authored and battle-tested first. This repo is
the public, install-from catalog, and the packs are how its standards reach every other repo.

---

## Skills vs. MCP vs. prompts

| | A prompt | An MCP server | An Agent Skill |
|---|---|---|---|
| **What it is** | Text you paste | A connection to tools and data | A model-invoked capability |
| **Gives the agent** | Instructions, once | New actions (APIs, files, DBs) | Expert knowledge plus workflow |
| **Activation** | Manual, every time | Always on once connected | Auto-loads when relevant |
| **Token cost** | Every turn | Tool schemas always present | Near zero until triggered |
| **Portability** | One chat | A server you run | A versioned folder, shared across runtimes |

Use a **skill** to teach the agent *how* to do something well. Use **MCP** to give it *access* to a
system. Use a **prompt** for a one-off. Many skills here pair with an MCP server.

---

## Works with six runtimes

Agent Skills are a portable format. One adapter guide per runtime lives in [`runtimes/`](runtimes/).

| Runtime | Maturity | Guide |
|---|---|---|
| Claude Code | Native | [`runtimes/claude-code.md`](runtimes/claude-code.md) |
| Antigravity (`agy`) | Substrate-compatible | [`runtimes/antigravity.md`](runtimes/antigravity.md) |
| OpenCode | Adapter pattern | [`runtimes/opencode.md`](runtimes/opencode.md) |
| Codex CLI | Per-skill MCP wrap | [`runtimes/codex.md`](runtimes/codex.md) |
| Gemini CLI | Per-skill template | [`runtimes/gemini-cli.md`](runtimes/gemini-cli.md) |
| Cursor | Per-skill convert | [`runtimes/cursor.md`](runtimes/cursor.md) |

The rationale for MCP as the universal bridge is in [`MULTI_RUNTIME.md`](MULTI_RUNTIME.md).

---

## Anatomy of a skill

```
free-skills/<skill-name>/
├── SKILL.md          # required: frontmatter + instructions
├── references/       # optional: deep docs loaded on demand
├── scripts/          # optional: executable helpers the agent runs
└── assets/           # optional: templates, fonts, icons used in output
```

```yaml
---
name: mcp-architecture          # lowercase, hyphenated, 64 chars or fewer
description: Design and implement MCP servers... Use when architecting an MCP server...
---
```

The `description` is the most important line. It is what the model uses to decide *when* to load
the skill. State what it does and when to use it, with trigger keywords.

Authoring standard: [`spec/README.md`](spec/README.md). Start here: [`template/SKILL.md`](template/SKILL.md).

---

## Quality and validation

Zero-dependency scripts enforce the standard on every push and pull request
([`validate.yml`](.github/workflows/validate.yml), [`pack-tests.yml`](.github/workflows/pack-tests.yml),
[`catalog-check.yml`](.github/workflows/catalog-check.yml)):

```bash
python3 scripts/validate_skills.py           # frontmatter + structure, exits non-zero on failure
python3 scripts/generate_catalog.py --check  # docs/CATALOG.md matches the tree
python3 scripts/generate_site.py --check     # docs/index.html matches the tree
python3 scripts/check_counts.py              # README counts match the tree
python3 scripts/check_links.py               # no broken internal links
node scripts/build-catalog.mjs --check       # catalog/skills.json matches the marketplace
node --test scripts/tests/absorb.test.mjs    # the four absorption gates still refuse
node --test scripts/tests/harness-e2e.test.mjs # harness end-to-end tests
```

Inbound external work runs through [`ABSORPTION.md`](ABSORPTION.md): license, provenance,
distinctness, attestation. `node scripts/absorb.mjs` refuses rather than warns. What has entered
is recorded in [`ABSORBED.md`](ABSORBED.md).

> [!NOTE]
> **Pinned upstream, 2026-10-10.** [affaan-m/ECC](https://github.com/affaan-m/ECC) at `4eb71d92a39cab44ad40ac9d8a6a5ccb4029d6c2` (MIT) is a dependency of the Claude config repo, not a prose dump in `free-skills/`. Patterns that cleared the four gates are listed in [`ABSORBED.md`](ABSORBED.md). The port receipt is [`docs/ecc-port-report.md`](docs/ecc-port-report.md). Watching a repo is not the same as absorbing it.

---

## Catalog site

`scripts/generate_site.py` renders the catalog to `docs/index.html`. Every skill shows its rung on the proof ladder,
opens into a sheet with the command that installs it alone, and deep-links as `#skill=<name>`. The
visual system (tokens, type, components) is documented in [`docs/DESIGN.md`](docs/DESIGN.md). It deploys as a static site to
Vercel with the committed [`vercel.json`](vercel.json), or to GitHub Pages from the `docs/` folder.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffrankxai%2Fclaude-skills-library)

---

## Strategy

The plan to make this the reference skills library, in one page: [`docs/STRATEGY.md`](docs/STRATEGY.md).
The short version:

1. **Evals before volume.** Ship the eval suite, the passing cases, and the failing ones, for the top skills first.
2. **Packs are the product.** Enforcement, provenance, and tests are what a skills directory cannot give you.
3. **Absorb patterns, not prose.** The best skills from other libraries enter through the four gates, with credit, or are depended on, never pasted.
4. **One canonical copy.** Skills that exist in several estate repos get mirrored here and installed back from here.

---

## Community

- [Ask a question](https://github.com/frankxai/claude-skills-library/discussions/categories/q-a), [share a working example](https://github.com/frankxai/claude-skills-library/discussions/categories/show-and-tell), or [suggest an idea](https://github.com/frankxai/claude-skills-library/discussions/categories/ideas).
- [Report a bug or request a skill](https://github.com/frankxai/claude-skills-library/issues/new/choose) with the affected skill and a small, shareable example.
- [Contribute a fix or skill](CONTRIBUTING.md). Evidence from real use and clear source attribution are what get a PR merged.
- [Report a vulnerability privately](SECURITY.md).

See [`SUPPORT.md`](SUPPORT.md) for routing and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) for participation. Remove credentials and private material before posting.

---

## Contributing

1. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and the [authoring standard](spec/README.md).
2. Copy [`template/`](template/) to `free-skills/<skill-name>/` and write your `SKILL.md`.
3. Run `python3 scripts/validate_skills.py` and `python3 scripts/generate_catalog.py` until both are clean.
4. Open a pull request.

---

## Related repositories and web guides

- **[FrankX Skills Hub](https://www.frankx.ai/skills)**: interactive [Skill Builder](https://www.frankx.ai/skills/builder) for generating `SKILL.md` files and curated [domain skill overview](https://www.frankx.ai/resources/skills).
- **[Claude Code Skills: The 10 You Actually Need](https://www.frankx.ai/blog/claude-code-skills-2026-the-10-you-need)** and **[AI Architecture Blueprints](https://www.frankx.ai/ai-architecture)**: field notes and reference topologies from production deployments.
- **[frankxai/skills](https://github.com/frankxai/skills)** and **[frankxai/creator-skills](https://github.com/frankxai/creator-skills)**: the curated, actively maintained lanes for AI architects and for creators. This library is the full catalog behind them.
- **[frankxai/agentic-creator-os](https://github.com/frankxai/agentic-creator-os)**: the canonical, larger source for skills, agents, and commands. New skills are authored and battle-tested there first.
- **[frankxai/Starlight-Intelligence-System](https://github.com/frankxai/Starlight-Intelligence-System)**: the substrate. Persistent context, memory, and the multi-agent layer the skills run on.
- **[frankxai/starlight-design-intelligence](https://github.com/frankxai/starlight-design-intelligence)**: the design and editorial kernel the `web-excellence` pack enforces.

---

## FAQ

**Does loading 151 skills bloat my context?**
No. Only each skill's `name` and `description` is preloaded for routing. The body loads when a skill
triggers, and `references/` load only when read. A library of 151 costs almost nothing until a skill fires.

**How does the right skill get picked from a library this large?**
By the `description`. Every skill states what it does and when to use it with explicit trigger
keywords. If one mis-triggers, sharpen its description. PRs welcome.

**Do I have to install all of them?**
No. Install the plugin for everything, `npx skills add` a curated lane, or copy the folders you want.

**Is this affiliated with Anthropic?**
No. It is an independent, MIT-licensed library built on Anthropic's open Agent Skills format. Skills
under `free-skills/anthropic/` are upstream reference skills that retain their original licenses.

**Can I use these outside Claude Code?**
Yes. See [`runtimes/`](runtimes/) for Antigravity, OpenCode, Codex, Gemini CLI, and Cursor.

---

## Would you pay for a skill that proves it works?

Every first-party skill here is free and MIT. That is not changing. Skills under `free-skills/anthropic/` keep Anthropic's own terms.

A skill is prose until something tests it. The idea on the table: a pack where every skill ships
with its eval suite, the cases it passes, and the cases it fails. The first version is already in
this repo and free: [`packs/skills-with-evals`](packs/skills-with-evals), ten skills, their cases,
the summary script and the full output of a run in which none of them passed. There is no paid
product today. Before building one, say whether it should exist, and name the band.

**[Tell us what it is worth](https://github.com/frankxai/claude-skills-library/discussions/new?category=ideas&title=Skills%20with%20evals)**

Answers decide which skill is rerun first. Nothing is held back for people who answer: the cases,
the script and the record are MIT like the rest of the library.

---

## License

MIT. See [LICENSE](LICENSE). Imported skills retain their upstream licenses, recorded in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and in each vendored folder.

---

<div align="center">

<img src="assets/logo.svg" width="64" alt="Claude Skills Library mark"/>

**[Free AI Builder Atlas (Whop)](https://whop.com/starlight-intelligence/)** · **[skills.sh Listing](https://skills.sh/frankxai/claude-skills-library)** · **[Join the eval-pack list](https://www.frankx.ai/waitlist?intent=claude-skills-library&utm_source=github&utm_medium=readme&utm_campaign=claude-skills-library)** · **[Web hub](https://www.frankx.ai/skills)** · **[Star the repo](https://github.com/frankxai/claude-skills-library)** · **[Catalog](docs/CATALOG.md)** · **[Issues](https://github.com/frankxai/claude-skills-library/issues)** · **[Discussions](https://github.com/frankxai/claude-skills-library/discussions)**

</div>
