---
name: frontier-model-routing
description: >
  Route tasks across Gemini Omni/AI Studio, Claude, Codex, capped fast models, and local LLMs by
  matching workload shape to pricing shape with cross-model verification. Use for model routing.
license: MIT
compatibility: Agent Skills portable standard (Claude Code, Codex, Antigravity, Gemini CLI, Cursor, OpenCode)
metadata:
  version: "1.0.0"
  category: ai-agents-and-orchestration
---

# Frontier & Omni Model Routing

Never send every task to one model—and **never** put an expensive frontier model on an unbounded
autonomous loop. Match **workload shape** to **pricing shape** and enforce cross-model review.

## When to Use

- Choosing which model family (Gemini Omni, Claude, Codex/GPT, fast Flash models, or local
  Ollama/vLLM) should execute or verify a workflow.
- Designing AI Gateway caps, fallback chains, or Maker-vs-Checker review policies.

## Routing Matrix (Workload -> Model Shape)

| Workload Shape | Primary Model Tier | Cross-Model Checker | Why |
|---|---|---|---|
| **Multimodal / Omni (Live Voice, Video QA, Screenshots, 1M+ Context)** | **Gemini Frontier / Gemini Omni** (AI Studio for prototyping -> Vertex/ADK in prod) | **Claude** (vision/editorial critique) | Native audio/video/image comprehension and massive context windows |
| **Deep Architecture, Security Review & Editorial Taste** | **Claude** (subscription seat first for interactive sessions) | **Gemini** or **Codex** | Strongest architectural restraint, nuance, and security boundary checks |
| **High-Volume Codegen, Refactors & Exact-SHA PR Reviews** | **Codex / GPT** (subscription seat first) | **Claude** or **Gemini** | Fast surgical diffs and reliable P1/P2 PR review coverage |
| **Unattended Loops, Bulk Extraction & Automated Checkers** | **Fast Flash / Open-Weight Models** (DeepSeek Flash, Qwen, GPT-OSS) behind a **hard daily cap** | Cross-provider reviewer | Prevents 60x cost blowups when loops run thousands of calls per hour |
| **Private Vaults & Zero-Egress Data** | **Local Ollama / vLLM** over private LAN | Local deterministic tests | Zero cloud egress for personal, legal, or family-office records |

## Four Cost & Quality Guardrails

1. **Seats first, meters second:** Exhaust flat-rate human-paced coding seats before routing
   interactive engineering through metered per-token APIs.
2. **Hard gateway ceilings on loops:** Every automated loop or background swarm must run behind a
   strict daily dollar cap and rate-limiting pacer that fails closed (`429`) instead of draining
   a card.
3. **Prototype multimodal in AI Studio, graduate to Git:** Tune Gemini Live/Omni prompts and JSON
   schemas interactively in Google AI Studio, then freeze the verified schema and model ID in version
   control.
4. **Maker != Checker:** Never let the model family that wrote a consequential change be the sole
   approver of its own PR. Require an independent model family or deterministic eval suite to sign
   off at the exact commit SHA.
