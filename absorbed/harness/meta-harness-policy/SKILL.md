---
name: meta-harness-policy
description: "Decouple agent policies, capability catalogs, sandboxing, and spend ceilings from individual coding CLIs so briefs, permissions, and verification work uniformly across Claude Code, Codex, OpenCode, Antigravity, and Grok."
license: Apache-2.0
---

# Meta-harness policy

Treat each coding CLI runtime (Claude Code, Codex, OpenCode, Gemini CLI, Grok, Antigravity) as a swappable worker adapter while keeping policy, memory, spend limits, and human gates in one harness-agnostic layer.

## Portable policy contract

- **Write rules once, project everywhere:** canonical contracts live in `AGENTS.md`, `skills/`, and `.agent-harness/` manifests, never inside vendor-specific prompts that drift apart.
- **Explicit capability deny lists:** read-only roles (`scout`, `researcher`, `reviewer`, `verifier`) carry explicit deny rules for file edits, git commits/pushes, deployment MCPs, and destructive shell patterns regardless of which model runs them.
- **Runtime containment:** every worker writes temporary state, receipts, and worktrees inside its designated runtime directory (`~/.agent-harness/` or `~/.starlight/`), keeping host user profiles and primary checkouts clean.
- **Spend and model-tier routing:** bind routine exploration to fast/cheap tiers, coding to standard DeepSeek/Sonnet tiers, and independent verification to a distinct model or fresh-context session with explicit timeouts and step caps.
- **Non-delegable human boundary:** no adapter or harness may autonomously merge to `main`, publish public packages, spend money, or mutate credentials.

## Provenance

Re-expressed from `omnigent-ai/omnigent` (`4614ea9c54cd3ad80642c8437ad4272455077616`, Apache-2.0) harness-agnostic policy and multi-CLI orchestration architecture, mapped onto Starlight's 6-platform adapter stack, OpenCode role deny lists, and SIP human gates.

Built on SIP.
