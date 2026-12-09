# Runtime editions

A runtime edition is a repository a stranger installs into one agent harness. It is not a second
catalog. Every skill in an edition is copied from this repository at a recorded commit, hashed,
and checked by the edition's own `scripts/verify.mjs`.

## Why editions exist

Each harness needs different scaffolding: a plugin manifest and Stop hooks for Claude Code, an
`AGENTS.md` ladder and approval profiles for Codex, MCP config for Antigravity, cron and memory
rules for Hermes, permissions and lanes for OpenCode. That scaffolding is the product. The skills
are the content.

## The rule

One catalog, many thin distributions.

- Skills are authored here and only here.
- An edition may add `runtime/` files: config, contracts, profiles, install steps.
- An edition may not edit a skill. `scripts/verify.mjs` fails when it does.
- An edition's `manifest.json` records the catalog commit, the file list and a sha256 per file.

## Build

```bash
CATALOG_COMMIT=$(git rev-parse --short HEAD) node scripts/editions/build.mjs
node scripts/editions/build.mjs codex     # one edition
```

Output lands in `dist/editions/<repo>/` as a complete repository body. `dist/` is not committed.
Each edition is its own repository; publish it with `scripts/editions/publish.ps1`.

## Current editions

| Repo | Runtime | Skills |
|---|---|---:|
| `codex-skill-library` | Codex | 16 |
| `antigravity-skill-library` | Antigravity / Gemini | 16 |
| `grok-skill-library` | Grok | 14 |
| `hermes-skill-library` | Hermes | 12 |
| `opencode-skill-library` | OpenCode | 14 |

`frankxai/claude-skills-library` is both the catalog and the Claude Code edition. It keeps that
double role because it carries the stars, the inbound links and the plugin entry.

## Adding a skill to every edition

1. Author or absorb it here.
2. Validate it: `node scripts/validate-skills.mjs`.
3. Add the name to the `skills` array in the editions that should carry it.
4. Rebuild. An unknown name fails the build on purpose.
