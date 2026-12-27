# Routing matrix reference

This file expands the routing rules in `SKILL.md` into tables, worked examples, and metrics.

## Data class decision tree

1. Does the payload contain a secret value, a vault path, finance data, health data, personal
   history, or employer history? If yes, DC1. Stop.
2. Does it contain text copied from a private source (chat archive, private note, private repo,
   internal document)? If yes, run the fail-closed stripper with the entity list. Clean result
   becomes DC2. Any error or remaining hit stays DC1.
3. Is every byte already public (open-source repo, public docs, public issue, public web page)?
   If yes, DC3.
4. Otherwise, DC1.

The tree runs on the exact payload that will be sent, including attachments, logs, and error
traces. A stack trace from a private repo is not DC3.

## Lane matrix

| Tier | Example families | Accepts | Quota shape | Reset | Role |
|---|---|---|---|---|---|
| `fast` | DeepSeek flash, Qwen flash, similar low-cost models | DC2, DC3 | Large weekly quota | Weekly | Default for mechanical, build, and docs work |
| `mid` | Mid-tier reasoning model | DC1 via subscription only, DC2, DC3 | Moderate weekly quota | Weekly | Escalated implementation, single-domain review |
| `top` | Top reasoning model | DC1 via subscription only, DC2, DC3 | Small weekly quota | Weekly | Architecture, contracts, security, adversarial review |
| `local` | Local runtime on the workstation | DC1, DC2, DC3 | Unlimited | None | All DC1 work, offline work |
| `subscription` | Paid subscription CLI with zero-retention terms | DC1, DC2, DC3 | Plan allowance | Plan cycle | DC1 work that needs a frontier model |

A lane declares which data classes it accepts. The router never sends a payload to a lane that
does not list its class. DC1 lanes are only `local` and `subscription`.

## Task kind to tier

| Task kind | Default tier | Escalation trigger |
|---|---|---|
| Formatting, renames, codemods | `fast` | `repeated_failure` |
| Docs, changelogs, README updates | `fast` | `ambiguous_requirements` |
| Test scaffolding against an existing spec | `fast` | `repeated_failure` |
| Mechanical bug fix with a known cause | `fast` | `cross_file_debugging` |
| Implementation against a written spec | `fast` or `mid` | `architecture_decision` |
| Single-domain code review | `mid` | `adversarial_review` |
| Architecture or interface design | `top` | none, already top |
| Auth, billing, payments, migrations | `top` | none, already top |
| Cross-family verification | `mid` or `top` | `checker_role` |
| DC1 finance, health, personal, employer work | `local` or `subscription` | none, class gate wins |

## Escalation table

| Trigger | Evidence required | Unlocks | Stop condition |
|---|---|---|---|
| `ambiguous_requirements` | Two written readings of the ask | `mid`, `top` | Requirements resolved; return to fast |
| `architecture_decision` | A decision that other modules or agents inherit | `mid`, `top` | Decision recorded; return to fast |
| `cross_file_debugging` | Failure spans more than two modules, cause unknown | `mid`, `top` | Root cause found; fix returns to fast |
| `security_or_money_path` | Auth, billing, payments, secrets, schema migration | `top` | Change reviewed and signed off |
| `contract_authoring` | Spec, schema, or interface others will follow | `top` | Contract merged |
| `adversarial_review` | A design or diff to break | `top` | Findings triaged |
| `repeated_failure` | Fast lane failed the same gate twice | `mid`, then `top` | Gate passes |
| `checker_role` | Verifying another family's artifact | `mid`, `top` | Sign-off recorded |

Escalation is per task. A session that escalated one task does not stay escalated.

## Checker pairings

| Maker family | Allowed checker families | Notes |
|---|---|---|
| DeepSeek | Anthropic, OpenAI, Google, local | Fast-lane output checked by a different family |
| Qwen | Anthropic, OpenAI, DeepSeek, local | Same rule |
| Anthropic | OpenAI, DeepSeek, Qwen, local | Checker reads the diff, not the summary |
| OpenAI | Anthropic, DeepSeek, Qwen, local | Same rule |
| Google | Anthropic, OpenAI, DeepSeek, local | Same rule |
| Local | Any hosted family or a different local model | Local-to-local only when the model weights differ |

Rules for the checker:

- Receives the diff, the acceptance criteria, and the commands to run. Not the maker's summary.
- Signs the exact artifact hash. A new commit invalidates the sign-off.
- Returns `pass`, `fail`, or `needs-human` with evidence.
- If no other family is available, the artifact is held. It is not self-approved.

## Worked examples

### Example 1: docs update on a public repo

Payload is a public README. Class DC3. Task kind `docs`. No triggers. Fast lanes: `flash-a` at 62
percent with 31.5 hours to reset, `flash-b` at 87.5 percent with 12 hours to reset. `flash-b` is
throttled, so the router picks `flash-a`. Checker: a different family reviews the diff before
merge.

### Example 2: refactor using a private excerpt

A private note is pasted into the prompt. The stripper runs with the entity list, replaces an
email and a phone number, and verifies clean. Class DC2. Task kind `build`. No triggers. Router
picks the fast lane with the soonest reset among non-throttled lanes. If the stripper raises, the
payload stays DC1 and routes to `local`.

### Example 3: finance summary

Payload contains bank balances. Class DC1. Only `local` and `subscription` lanes are eligible. The
router picks `local`. No fast or metered lane is considered, regardless of quota.

### Example 4: all fast lanes throttled

`flash-a` at 90 percent, `flash-b` at 88 percent. No escalation trigger. The router returns
`queue` with `next_reset_hours` equal to the earliest reset. The task waits. If the task is
actually an architecture decision, the trigger `architecture_decision` is set and the router picks
`mid-a`.

### Example 5: maker and checker

`flash-a` (DeepSeek) writes a migration script. The task carries `security_or_money_path`, so the
maker was escalated to `top-a` (OpenAI). The checker must be a different family, for example
`mid-a` (Anthropic). The checker signs the artifact hash. A follow-up commit changes the hash and
requires a new sign-off.

### Example 6: expiring quota

A fast lane resets in 6 hours and sits at 70 percent used. A batch of DC3 docs tasks is queued.
The router picks that lane first because `resets_in_hours` is smallest among non-throttled fast
lanes, and marks `harvest: true`. After the batch, a new snapshot is captured.

## Anti-patterns

| Anti-pattern | Why it fails | Fix |
|---|---|---|
| Classifying the task instead of the payload | One pasted private excerpt leaks | Classify the exact payload |
| Sending DC1 to a metered API because the fast lane is cheap | Privacy breach | Class gate runs before quota |
| Auto-escalating when fast lanes are throttled | Burns top-tier quota on mechanical work | Queue, or require an explicit trigger |
| Retrying the stripper until it passes | Defeats fail-closed | One pass; failure stays DC1 |
| Maker signs its own work | Same blind spots | Cross-family checker |
| Checker reads the maker's summary | Summary hides the defect | Checker reads the diff and criteria |
| Sign-off not bound to a hash | Stale approval after a new commit | Bind to artifact SHA-256 |
| Spending fast quota on DC1 | Wastes quota and risks leakage | DC1 never touches fast lanes |

## Metrics

Track these weekly from the decision records:

| Metric | Target | Meaning |
|---|---|---|
| Fast-lane share of DC2 and DC3 mechanical, build, docs work | 75 to 85 percent | Cost efficiency |
| Escalation rate | Below 25 percent of tasks | Triggers are not overused |
| Checker coverage | 100 percent of shipped artifacts | Cross-family verification |
| Throttled-window starts | 0 | No work started at 85 percent or more |
| DC1 requests to metered APIs | 0 | Hard privacy invariant |
| Quota wasted at reset | Below 10 percent of weekly quota | Harvesting works |

## Quota snapshot schema

```json
{
  "captured_at": "2026-12-26T09:00:00Z",
  "lanes": [
    {"name": "flash-a", "family": "deepseek", "tier": "fast", "weekly_quota": 1000, "used": 620, "resets_in_hours": 31.5},
    {"name": "flash-b", "family": "qwen", "tier": "fast", "weekly_quota": 800, "used": 700, "resets_in_hours": 12.0},
    {"name": "mid-a", "family": "anthropic", "tier": "mid", "weekly_quota": 300, "used": 40, "resets_in_hours": 50.0},
    {"name": "top-a", "family": "openai", "tier": "top", "weekly_quota": 100, "used": 10, "resets_in_hours": 50.0},
    {"name": "local-a", "family": "local", "tier": "local", "weekly_quota": 0, "used": 0, "resets_in_hours": 0.0}
  ]
}
```

A `weekly_quota` of 0 means unlimited and is never throttled.

## Rollout checklist

- [ ] List every lane with family, tier, accepted data classes, and quota.
- [ ] Capture a quota snapshot before the first routed batch.
- [ ] Run the stripper on a sample private excerpt and confirm it raises on a planted email.
- [ ] Confirm DC1 routes only to `local` or `subscription`.
- [ ] Confirm a throttled lane at 85 percent is skipped.
- [ ] Confirm an escalated task returns to the fast lane on the next mechanical task.
- [ ] Confirm a same-family sign-off is rejected.
- [ ] Write decision records for one week and compute the metrics above.
