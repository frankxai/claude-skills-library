---
name: demand-signal-waitlist-funnels
description: "Design and implement honest two-step DemandSignal pre-launch waitlist funnels that capture buyer role, concrete job-to-be-done, and stated price band with skippable progressive profiling, bot protection, and explicit kill criteria—zero fake countdowns or fabricated scarcity. Use when validating willingness-to-pay for a new agent pack, SaaS product, cohort, or template before building checkout."
license: MIT
metadata:
  version: "1.0.0"
---

# Demand-signal waitlist funnels

Validate real buyer demand and willingness-to-pay before building full billing infrastructure by pairing an honest pre-launch product brief with a two-step, progressive `DemandSignal` capture flow—never fake countdown timers, invented queue positions (*"You are #4,821 in line"*), or coerced multi-field forms.

## Trigger boundaries

- **Activate when**: building pre-launch waitlists, early-access request funnels, or willingness-to-pay validation forms for digital products, skill packs, SaaS tiers, or operator labs.
- **Do not activate when**: running live self-serve checkout on Polar or Whop (`polar-whop-human-gated-commerce`) or building URL diagnostic scanners (`agentic-diagnostic-lead-magnets`).

## Why standard waitlists produce false-positive noise

An email-only box on a vague teaser page collects curious onlookers with zero purchase intent, while a 7-field mandatory enterprise intake form drops conversion by 70%. A **two-step progressive `DemandSignal` funnel** solves both:

- **Step 1 (Commitment receipt)**: captures `email` + `intentSlug` (which exact offer or pack triggered the click) + Cloudflare Turnstile / honeypot check. Immediately persists the lead so zero contacts are lost if the visitor closes the tab.
- **Step 2 (Skippable qualification)**: asks three fast, single-click questions (`buyerRole`, `primaryUseCase`, `statedPriceBand`) where **every field is optional and skippable**. Buyers with urgent pain answer at high rates (>50%) and tell you exact pricing bands (`EUR 0 free starter only`, `EUR 49–EUR 99 one-time`, `EUR 149–EUR 299 team pack`) before a single Stripe or Polar SKU is minted.

## Canonical `DemandSignal` schema & Next.js 16 route handler

```typescript
// lib/demand-signal-schema.ts
import { z } from 'zod';

export const DemandSignalStep1Schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  intentSlug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/),
  utmSource: z.string().max(64).optional(),
  utmCampaign: z.string().max(64).optional(),
  companyWebsiteHoneypot: z.string().max(0).optional(), // Must remain empty
});

export const DemandSignalStep2Schema = z.object({
  signalId: z.string().uuid(),
  buyerRole: z
    .enum(['founder-operator', 'staff-engineer', 'design-engineer', 'agency-builder', 'other'])
    .optional(),
  primaryUseCase: z.string().trim().max(280).optional(),
  statedPriceBand: z
    .enum(['eur-0-open-source-only', 'eur-49-to-99-individual', 'eur-149-to-299-team', 'eur-500-plus-advisory'])
    .optional(),
});

export type DemandSignalRecord = z.infer<typeof DemandSignalStep1Schema> &
  Partial<Omit<z.infer<typeof DemandSignalStep2Schema>, 'signalId'>> & {
    signalId: string;
    recordedAt: string;
    status: 'captured' | 'qualified';
  };
```

```typescript
// app/api/demand-signal/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { DemandSignalStep1Schema, DemandSignalStep2Schema } from '@/lib/demand-signal-schema';
import { appendDemandSignal, enrichDemandSignal } from '@/lib/demand-ledger';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = DemandSignalStep1Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'VALIDATION_FAILED' }, { status: 400 });
  }

  // Silent drop for bots filling hidden honeypot
  if (parsed.data.companyWebsiteHoneypot) {
    return NextResponse.json({ ok: true, signalId: randomUUID() }, { status: 200 });
  }

  const signalId = randomUUID();
  await appendDemandSignal({
    signalId,
    email: parsed.data.email,
    intentSlug: parsed.data.intentSlug,
    utmSource: parsed.data.utmSource,
    utmCampaign: parsed.data.utmCampaign,
    recordedAt: new Date().toISOString(),
    status: 'captured',
  });

  return NextResponse.json({ ok: true, signalId }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = DemandSignalStep2Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'VALIDATION_FAILED' }, { status: 400 });
  }

  await enrichDemandSignal(parsed.data.signalId, {
    buyerRole: parsed.data.buyerRole,
    primaryUseCase: parsed.data.primaryUseCase,
    statedPriceBand: parsed.data.statedPriceBand,
    status: 'qualified',
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}
```

## Decision arithmetic: 30-day kill and build thresholds

Every waitlist must ship with a pre-committed decision rule in the product repo (`docs/ops/demand-gate.md`) so teams do not build unvalidated products out of sunk-cost bias:

| 30-day qualified signal metric | Threshold | Action |
|---|---|---|
| Unique human submissions (`status: captured`) | `< 25` after 500 targeted visitors | Kill or rewrite the problem framing; do not build paid SKU |
| Paid-band share (`statedPriceBand != eur-0-open-source-only`) | `>= 30%` of Step-2 respondents (`>= 15` buyers) | Greenlight self-serve package + Polar/Whop staging |
| Top repeated `primaryUseCase` cluster | `>= 5` independent verbatim mentions | Make that exact workflow Deliverable #1 of v1.0 |

## Failure modes to block

1. **Manufactured scarcity & fake counters**: never display hardcoded *"Only 7 spots left"*, resetting midnight countdown clocks, or seeded waitlist totals (`baseCount + 1200`). State clearly that the offer is in pre-release validation and what already exists today for free.
2. **Blocking Step 1 on Step 2**: never delay saving the visitor's email until they finish multi-select survey questions.
3. **Unauthenticated `PATCH` enumeration**: bind Step-2 enrichment to an unguessable UUIDv4 (or short-lived HMAC token) and forbid `GET` reads on `/api/demand-signal` so PII cannot be scraped.
4. **Mislabeling a waitlist as live checkout**: button copy must read `"Join the waitlist"` or `"Request early access"` (sentence case), never `"Buy now"` when no deliverable is fulfilled immediately.

## Verification

Audit copy honesty, progressive persistence, and PII protection using [`references/checklist.md`](references/checklist.md).

Built on SIP.
