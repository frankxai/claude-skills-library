---
name: harness-flaw-attribution
description: "Trace an agent failure to the harness layer that caused it and accept a harness change only if it fixes that flaw without regressions. Use when an agent keeps failing the same way, when someone proposes another prompt edit as the fix, or when changing tools, hooks, context rules or permissions."
license: MIT
---

# Harness flaw attribution

Editing the prompt is the cheapest change, so it gets blamed for everything. Many failures come from the machinery around the model. Find the layer first, then change only that layer.

## Layers

| Layer | Typical evidence in the trace |
|---|---|
| Execution | Sandbox, timeout, missing binary, lost working directory |
| Tool interface | Wrong or missing parameters, an error hidden by the wrapper, unbounded output |
| Context and memory | The deciding fact was dropped, stale or never loaded |
| Lifecycle | Stopped early, looped, left work unfinished, orphaned a process |
| Observability | The trace cannot show what happened |
| Verification | "Done" was accepted without the required effect |
| Governance | An action was allowed that should be blocked, or the reverse |

A failure may carry several labels. If observability is one of them, repair it first, because the other labels are guesses until it is fixed.

## Procedure

1. **Collect** at least three failures with full traces. For a single failure, use `systematic-root-cause-debugging`.
2. **Mark the step** where the run first became unrecoverable. The visible error is usually later.
3. **Label** the layer and quote the trace line that supports it. No quote, no label.
4. **Locate** the file that implements that layer: schema, hook, wrapper, prompt or permission rule.
5. **Patch narrowly**, one flaw per change. State in advance which cases it should fix.
6. **Compare** before and after on the target cases and on a separate set that you did not look at while writing the patch.

## Accept or revert

Accept only when both hold:

- the target flaw occurs less often on its cases, over repeated runs
- the separate set loses no more than the limit you wrote down before running it

Otherwise revert. A higher total score with the target flaw unchanged is noise or luck, and it is not evidence for this patch. Keep the separate set frozen. Once you have tuned against it, it no longer tests anything.

Loosening a permission or skipping a check to make a run pass is a governance change. It needs the owner, whatever the score says.

## Record

`flaw, layer, quoted evidence, file changed, target before and after, separate set before and after, runs, decision`

## Provenance

Re-expressed from `HarnessFix/HarnessFix`, `docs/motivation_study.md` and `discussion/harness_flaw_patterns.md`, at `64796fed146871e3b6f0e4d7b456fdf079409f4f` (MIT). The seven layers and the bounded-regression acceptance rule are upstream's. Its authors report that 45.3% of about 57,780 records from 30 agent projects concern the harness; that is their figure and we have not reproduced it. The three-trace minimum, the quote rule, observability first and the owner rule are ours.

Built on SIP.
