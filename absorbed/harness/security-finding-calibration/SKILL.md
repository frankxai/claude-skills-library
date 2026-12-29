---
name: security-finding-calibration
description: "Decide whether a suspected vulnerability is a finding, a hypothesis or advice, and give confirmed findings a defensible severity. Use when triaging security scan or agent review output, when a report is full of highs, or before filing a security issue."
license: MIT
---

# Security finding calibration

This follows `security-review`, which looks for problems. Here you decide what each one is worth. Work only on code you own or are authorised to assess.

## Is it a finding?

Fill in all six parts from the source or a local test:

1. the less-trusted actor
2. the input or action the system accepts from them
3. the control that should stop them
4. the boundary they cross
5. the person or resource affected
6. the result that was observed

- **All six:** confirmed. It may carry a severity.
- **One part depends on something outside the repo**, such as a proxy rule or an identity policy: needs validation. Name the missing fact and who can supply it. It carries no severity, and a guess in either direction is wrong.
- **No boundary crossed:** advice. A missing best practice, a crash with no consequence for others, or a user affecting only their own data goes in a separate list.

## Severity

Severity follows what was shown, not the worst story that could be told.

| Level | Anchor |
|---|---|
| Critical | Without logging in: run code, read the whole data store, or take over any account |
| High | A control is fully defeated with real consequences, such as reading another tenant's data |
| Medium | A real boundary is crossed, but the reach is small or the conditions are unusual |
| Low | Non-secret internals leak, or large effort yields little |
| Informational | Harmless alone, useful as a step in something larger |

To choose between high and medium, ask whether the result defeats the control or only weakens it. If you cannot name the damage in one sentence, lower the level.

## Proving it safely

- Test locally with invented users, data and secrets, and stop at the first decisive effect, such as one dummy record returned to the wrong dummy user.
- Never probe production, a third party or a real person's data to settle a question. Mark it as needing validation instead.
- If the code cannot be isolated, do not run it. Reason from source and say so.

## Second reader

A reviewer who has not seen the first argument checks every confirmed finding against the source. When they are unsure, the item stays in the list marked `second check: unclear`. Silently dropping it hides a disagreement the owner should see.

## Output

For each finding: the six parts, level, evidence with `file:line`, second-check result, and the smallest change at the last trusted decision point, with a regression test. Give counts for confirmed, needs validation and advice separately. Report exploitable details privately to the owner, never in a public issue.

## Provenance

Re-expressed from `cloudflare/security-audit-skill`, `skills/security-audit/SKILL.md` (core principles), at `ff8913ca900023b4b50b7d0db54fb9c321d7d29f` (MIT). The boundary parts, severity anchors, high and medium test and minimum-effect rule are upstream's. Its six-phase audit is not absorbed; install upstream for that. The three-way sort, separate counts and private reporting rule are ours.

Built on SIP.
