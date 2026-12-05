---
name: agentic-project-factory
description: >
  Design project-specific AI agents and durable automations using skills first, bounded MCP tools,
  single-orchestrator workflows, and fail-closed human gates. Use when building project agents.
license: MIT
compatibility: Agent Skills portable standard (Claude Code, Codex, Antigravity, Gemini CLI, Cursor, OpenCode)
metadata:
  version: "1.0.0"
  category: ai-agents-and-orchestration
---

# Agentic Project Factory

Build project-specific agents and automations that stay observable, bounded, and cheap to operate—
without spawning a new orchestrator framework for every repository.

## When to Use

- Adding automated workflows, scheduled checks, or a specialized agent to an application or repo.
- Deciding whether a project needs a reusable `SKILL.md`, a durable workflow, or a standalone agent.

## 1. The Skills-First Gate

Before creating a new persistent agent, run this three-step check:
1. **Can a `SKILL.md` + deterministic script solve it?** If the task shares the main coding agent's
   tools and memory, ship a skill + test script—do not add agent coordination overhead.
2. **Does it need durable retries or webhook triggers?** Wrap the deterministic steps in a single
   **Workflow** (e.g., Cloudflare Workflows + Queues for cross-service pipelines, or app-local
   workflows for single-app UI flows).
3. **Only spawn a dedicated agent** when the project genuinely requires a separate **permission
   boundary, credential scope, memory store, or runtime isolation** (e.g., an untrusted PR triage
   worker or enterprise Google ADK + A2A service on Cloud Run).

## 2. Project Agent Blueprint (5 Mandatory Parts)

1. **Bounded Role & Ownership:** Define exact permitted repositories, file globs, and non-goals.
2. **Scoped MCP Tool Surface:** Expose only minimal read/write tools via MCP with explicit auth,
   tool annotations (`readOnlyHint`, `destructiveHint`), and short-lived scoped tokens.
3. **Durable Execution + Receipt:** Every run must emit a structured receipt (`commitSha`, `model`,
   `latencyMs`, `estimatedCostUsd`, `checksPassed`, `verdict`) so interrupted steps resume cleanly.
4. **Independent Verification Gate:** Pair every maker agent with an automated test suite and a
   cross-model verifier before merging changes.
5. **Fail-Closed Human Gates:** Agents stage drafts, build artifacts, and run checks autonomously—but
   **never** execute live spend, pricing changes, credential rotation, DNS edits, or production store
   uploads without explicit human approval.

## Pitfalls to Avoid

- **Split-brain orchestration:** Never mirror the same pipeline across two schedulers (e.g., cron +
  n8n + Workflows). Pick one canonical owner per process.
- **Unbounded retry storms:** Exponential backoff + max-iteration caps + circuit breakers are
  mandatory on every autonomous webhook or queue consumer.
- **Claiming done from logs alone:** A subagent finishing or committing is not verification; require
  a passing check on the final commit SHA.
