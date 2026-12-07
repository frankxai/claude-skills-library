---
name: systematic-root-cause-debugging
description: "Diagnose failures with a strict 4-phase root-cause discipline: reproduce and trace backwards before proposing fixes, compare against working code, test one variable at a time, and stop after two failed attempts to challenge the premise."
license: MIT
---

# Systematic root-cause debugging

Guessing fixes in the dark piles defensive patches onto broken assumptions. Trace the defect to its origin before editing a single line of implementation.

## Iron law

No production code change without reproducing the failure and tracing its upstream cause first.

## Four phases

1. **Reproduce and trace backward:** run the failing test or CI job log (`gh run view --log-failed`), record the exact error string, and walk backward from the crash site to where bad data or state entered.
2. **Compare against a working reference:** inspect a sibling route, script, or commit that works in the same repo. List every difference in imports, environment assumptions, Windows shims, or config schemas before guessing.
3. **Single-variable hypothesis and failing test:** state one explicit hypothesis ("X fails because Y passes Z"), write or run the smallest failing test that reproduces it, and change only one variable to verify.
4. **Two-failure circuit breaker:** if two sequential hypotheses fail at the same gate, stop patching symptoms. Question the premise (missing runtime dependency, wrong target file, incompatible ABI, or stale base branch) and escalate or re-plan.

## Provenance

Re-expressed from `obra/superpowers` (`22f0b463e7a5e579904dd6211a520321035526f7`, MIT) `systematic-debugging` 4-phase root-cause framework, aligned with Windows/Node/CI debugging across the Starlight estate.

Built on SIP.
