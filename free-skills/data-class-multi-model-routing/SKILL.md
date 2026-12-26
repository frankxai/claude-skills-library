---
name: data-class-multi-model-routing
description: Route agent work across models by data class and quota. Use when deciding which model or lane may touch a payload, when a weekly quota is about to reset, when a fast lane is throttled, or when a second model family must verify another family's output. Covers Data Class 1, 2, and 3 definitions, a fail-closed PII stripper, routing 75 to 85 percent of mechanical, build, and docs work to fast low-cost lanes, harvesting expiring weekly quotas, skipping windows at 85 percent or more used, explicit escalation criteria, and cross-family maker-not-checker sign-off.
license: MIT
compatibility: Python 3.11+; any model provider or local runtime; macOS, Linux, or Windows
metadata:
  version: 1.0.0
  category: agent-operations
  tags: routing, data-classification, quotas, verification, privacy
  last-verified: 2026-12-26
---

# Data-class multi-model routing

Every task makes two decisions before a model runs: where may this payload go, and which eligible
lane runs it now. Data class answers the first. Quota state answers the second. The default is the
most private class and the cheapest lane that passes the class gate.

## When to use this

- You are choosing which model or lane should handle a piece of work.
- A payload contains private, financial, health, or employer material and you need to know where
  it may be sent.
- You want to spend expiring weekly quotas on useful work without hitting throttled windows.
- You need a second model family to verify an artifact before it ships.

## Data classes

| Class | Contents | Allowed destinations | Gate |
|---|---|---|---|
| DC1 | Vaults, secrets, finance, personal, health, employer history | Local models, or paid subscription CLIs with zero-retention terms | None. Never sent to metered third-party APIs |
| DC2 | De-identified or sanitized technical and creative excerpts | Fast, mid, top, local, or subscription lanes | Fail-closed PII stripper must verify clean |
| DC3 | Public open-source repos, public docs, public issues | Any eligible lane | None |

Rules:

- Classify per payload, not per task. A task about a public library becomes DC2 the moment a
  private excerpt is pasted into it.
- When unsure, choose DC1. Moving up a class requires a clean verification, never a guess.
- Re-classify after any edit that adds context, attachments, or logs.
- A payload that fails verification stays DC1. Do not retry the stripper until it passes.
- Record the class in the decision record so the routing can be audited.

## Fail-closed PII stripper

The stripper replaces known patterns and an explicit entity list, then verifies the result. Any
remaining hit raises, and the caller keeps the payload at DC1.

```python
import re

PII_PATTERNS = {
    "email": re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    "phone": re.compile(
        r"(?<!\w)(?:\+\d{1,3}[\s.-]?(?:\(?\d{1,4}\)?[\s.-]?){2,4}\d{2,4}"
        r"|\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}"
        r"|\d{3}[\s.-]\d{3}[\s.-]\d{4})(?!\w)"
    ),
    "api_key": re.compile(r"\b(?:sk|pk|rk)-(?:proj-)?[A-Za-z0-9_-]{16,}\b"),
    "github_token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
    "aws_key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "jwt": re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
    "private_key": re.compile(
        r"-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)"
    ),
    "private_key_end": re.compile(r"-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----"),
    "ipv4": re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b"),
    "iban": re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b"),
    "url_credentials": re.compile(r"https?://[^/\s:@]+:[^/\s@]+@"),
}


class StripperError(RuntimeError):
    pass


def strip_pii(text: str, *, extra_terms: list[str] | None = None) -> str:
    if not isinstance(text, str):
        raise StripperError("payload must be text")
    out = text
    for name, pattern in PII_PATTERNS.items():
        out = pattern.sub(f"[{name.upper()}]", out)
    for term in extra_terms or []:
        if term.strip():
            out = re.sub(re.escape(term), "[ENTITY]", out, flags=re.IGNORECASE)
    return out


def verify_deidentified(text: str, *, extra_terms: list[str] | None = None) -> list[str]:
    hits = [name for name, pattern in PII_PATTERNS.items() if pattern.search(text)]
    lowered = text.lower()
    hits += [f"term:{t}" for t in (extra_terms or []) if t.strip() and t.lower() in lowered]
    return hits


def to_dc2(text: str, *, extra_terms: list[str] | None = None) -> str:
    if not isinstance(text, str):
        raise StripperError("payload must be text")
    if PII_PATTERNS["private_key"].search(text) or PII_PATTERNS["private_key_end"].search(text):
        raise StripperError("private key material detected; hold payload in DC1")
    cleaned = strip_pii(text, extra_terms=extra_terms)
    remaining = verify_deidentified(cleaned, extra_terms=extra_terms)
    if remaining:
        raise StripperError(f"de-identification failed: {remaining}")
    return cleaned
```

Regexes cannot find personal names. For any payload from a private source, pass the names and
organizations that appear in it as `extra_terms`, and keep a short allowlist of public identifiers
(library names, product names, public authors) that may survive. If you cannot enumerate the
entities, the payload stays DC1.

## Quota-aware routing

Target mix: 75 to 85 percent of mechanical, build, and docs work on DC2 or DC3 goes to fast,
low-cost lanes. Higher tiers are reserved for the escalation triggers below.

| Tier | Typical lane | Used for | Weekly quota |
|---|---|---|---|
| `fast` | DeepSeek flash, Qwen flash, similar | Mechanical edits, formatting, extraction, docs, test scaffolding | Large, resets weekly |
| `mid` | Mid-tier reasoning model | Implementation against a spec, single-domain review, refactors | Moderate |
| `top` | Top reasoning model | Architecture, contracts, cross-file debugging, adversarial review | Small |
| `local` | Local runtime | All DC1 work | Unlimited |
| `subscription` | Paid subscription CLI with zero retention | DC1 work that needs a frontier model | Plan allowance |

Two quota rules:

- Throttle: a lane at 85 percent used or more is skipped. Do not start work on a throttled lane.
- Harvest: among lanes of the same tier that are not throttled, pick the one whose quota resets
  soonest, so expiring quota is used before it is lost.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Lane:
    name: str
    family: str
    tier: str  # fast | mid | top | local | subscription
    data_classes: frozenset[str]
    weekly_quota: int
    used: int
    resets_in_hours: float

    @property
    def used_ratio(self) -> float:
        return self.used / self.weekly_quota if self.weekly_quota > 0 else 0.0

    @property
    def throttled(self) -> bool:
        return self.weekly_quota > 0 and self.used_ratio >= 0.85


ESCALATION_TRIGGERS = frozenset({
    "ambiguous_requirements",
    "architecture_decision",
    "cross_file_debugging",
    "security_or_money_path",
    "contract_authoring",
    "adversarial_review",
    "repeated_failure",
    "checker_role",
})
TOP_ONLY_TRIGGERS = frozenset({"security_or_money_path", "contract_authoring", "adversarial_review"})
TIER_ORDER = {"fast": 0, "mid": 1, "top": 2, "local": 3, "subscription": 4}
DATA_CLASSES = frozenset({"DC1", "DC2", "DC3"})


def route(data_class: str, task_kind: str, lanes: list[Lane], triggers: set[str]) -> dict:
    if data_class not in DATA_CLASSES:
        return {"decision": "hold", "reason": "unknown data class"}
    eligible = [l for l in lanes if data_class in l.data_classes]
    if data_class == "DC1":
        eligible = [l for l in eligible if l.tier in {"local", "subscription"}]
    escalated = bool(triggers & ESCALATION_TRIGGERS)
    if escalated:
        allowed = {"top", "local", "subscription"} if triggers & TOP_ONLY_TRIGGERS else {"mid", "top", "local", "subscription"}
        eligible = [l for l in eligible if l.tier in allowed]
    else:
        eligible = [l for l in eligible if l.tier in {"fast", "local", "subscription"}]
    open_lanes = [l for l in eligible if not l.throttled]
    if not open_lanes:
        waits = [l.resets_in_hours for l in eligible if l.weekly_quota > 0]
        return {
            "decision": "queue",
            "data_class": data_class,
            "task_kind": task_kind,
            "reason": "no eligible lane below 85% usage",
            "next_reset_hours": min(waits) if waits else None,
        }
    chosen = min(open_lanes, key=lambda l: (TIER_ORDER[l.tier], l.resets_in_hours, l.used_ratio))
    return {
        "decision": "run",
        "data_class": data_class,
        "task_kind": task_kind,
        "lane": chosen.name,
        "family": chosen.family,
        "tier": chosen.tier,
        "used_ratio": round(chosen.used_ratio, 3),
        "resets_in_hours": chosen.resets_in_hours,
        "escalated": escalated,
        "harvest": chosen.weekly_quota > 0 and chosen.resets_in_hours <= 24,
    }
```

Decision outputs:

- `run`: a lane is chosen; execute and record the decision.
- `queue`: every eligible lane is throttled; wait for the reset or add an explicit trigger.
- `hold`: the data class is unknown or no lane accepts it; do not send.

## Escalation criteria

Escalate only when one of these triggers is present. Escalation is per task, not per session; the
next mechanical task returns to the fast lane.

| Trigger | When it applies | Unlocks |
|---|---|---|
| `ambiguous_requirements` | Two readings of the ask change the implementation | `mid`, `top` |
| `architecture_decision` | Choosing a boundary, storage model, or contract others inherit | `mid`, `top` |
| `cross_file_debugging` | A failure spans more than two modules and the cause is unknown | `mid`, `top` |
| `security_or_money_path` | Auth, billing, payments, secrets, migrations | `top` |
| `contract_authoring` | Writing a spec, schema, or interface other agents will follow | `top` |
| `adversarial_review` | Trying to break a design or a diff | `top` |
| `repeated_failure` | The fast lane failed the same gate twice | `mid`, then `top` |
| `checker_role` | Verifying another family's artifact | `mid`, `top` |

Escalation never bypasses the data-class gate. A DC1 task escalates to a local or subscription
lane, never to a metered API.

## Maker and checker

The model family that produced an artifact never signs it off. The checker is a different family,
receives the diff and the acceptance criteria rather than the maker's summary, and signs the exact
artifact hash. A new commit invalidates the sign-off.

```python
def pick_checker(maker_family: str, available: list[str]) -> str:
    candidates = [f for f in available if f != maker_family]
    if not candidates:
        raise RuntimeError("no cross-family checker available; hold the artifact")
    return candidates[0]


def accept_signoff(artifact_sha256: str, current_sha256: str, maker_family: str, checker_family: str, verdict: str) -> bool:
    return artifact_sha256 == current_sha256 and maker_family != checker_family and verdict == "pass"
```

## Quota harvesting

- Capture a quota snapshot before routing a batch: lane, family, tier, weekly quota, used, hours
  until reset.
- Before a weekly reset, run queued DC2 and DC3 work on lanes with remaining quota and
  `resets_in_hours <= 24`. The `harvest` flag in the route result marks these picks.
- Never spend fast-lane quota on DC1 work.
- Skip any lane at 85 percent used or more, even if its reset is minutes away.
- Record the snapshot after the batch so the next routing decision sees fresh numbers.

## Decision record

Write one record per routed task. Keep it local.

```json
{
  "task_id": "t-0001",
  "data_class": "DC2",
  "task_kind": "docs",
  "lane": "flash-a",
  "family": "deepseek",
  "tier": "fast",
  "used_ratio_before": 0.62,
  "resets_in_hours": 31.5,
  "escalated": false,
  "triggers": [],
  "checker_family": "anthropic",
  "artifact_sha256": "",
  "verdict": "pending"
}
```

## Failure modes and stop conditions

| Condition | Behavior |
|---|---|
| Unknown data class | `hold` |
| Payload fails de-identification | Keep DC1; do not retry until it passes |
| No lane accepts the class | `hold` |
| All eligible lanes at 85 percent or more | `queue` with `next_reset_hours` |
| Escalation trigger without a matching lane | `queue` or `hold`; never downgrade the class |
| Maker and checker share a family | Reject the sign-off |
| Artifact hash changed after sign-off | Re-verify |
| DC1 payload addressed to a metered API | Block before the request is built |

## References

- [`references/routing-matrix.md`](references/routing-matrix.md): lane matrix, task-kind table,
  checker pairings, worked examples, anti-patterns, and metrics.

## Provenance

Last verified 2026-12-26. The PII stripper, lane router, quota throttle and harvest ordering, and
cross-family sign-off checks were run against synthetic fixtures on Python 3.13.
