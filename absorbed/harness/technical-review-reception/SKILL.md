---
name: technical-review-reception
description: "Process PR and reviewer feedback with technical rigor instead of performative agreement: verify every claim against actual repository state, clarify all ambiguous items before implementing any subset, and push back with evidence when a suggestion breaks invariants."
license: MIT
---

# Technical review reception

Treat code review feedback as technical hypotheses to verify against the repository, never as social commands to rubber-stamp.

## Response rules

1. **Zero performative agreement:** skip phrases like "Great catch!" or "You're absolutely right!" Acknowledge the technical fact directly and inspect the exact `file:line` referenced.
2. **Clarify before partial execution:** if a reviewer raises items 1–6 and items 4–5 are ambiguous or interdependent, stop and clarify 4–5 before implementing 1–3. Partial fixes often invalidate each other.
3. **Verify against codebase invariants:** before applying a suggested change, check whether it conflicts with repo contracts (`SANITIZATION.md`, `production-truth-contract`, `SKILL-ESTATE` duplicate rules, or local design tokens).
4. **Push back with evidence when wrong:** if a suggestion introduces a regression, breaks YAGNI, or ignores platform constraints (such as Windows `.cmd` shims or Next.js SSR boundaries), reply with exact command output or file:line proof explaining why it should not be applied.
5. **Fix cleanly in order:** resolve blocking/correctness issues before style tweaks, and re-run the affected verification gate after every batch.

## Provenance

Re-expressed from `obra/superpowers` (`22f0b463e7a5e579904dd6211a520321035526f7`, MIT) `receiving-code-review` anti-sycophancy discipline, mapped to Starlight cross-vendor PR gates and repo contract enforcement.

Built on SIP.
