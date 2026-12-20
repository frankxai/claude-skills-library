---
name: polar-whop-human-gated-commerce
description: "Architect self-serve BYOK digital product, skill pack, and playbook funnels on Polar and Whop with SHA-256 release manifest verification, idempotent webhook entitlement delivery, and fail-closed Doctrine-0 human gates on pricing, SKU activation, and refunds. Use when staging or auditing agent-built digital commerce on Polar.sh or Whop."
license: MIT
metadata:
  version: "1.0.0"
---

# Polar and Whop human-gated commerce

Ship self-serve digital products (evaluated skill packs, Next.js registry licenses, BYOK operator playbooks, and diagnostic kits) across **Polar** (Merchant-of-Record for GitHub/CLI/license-key artifacts) and **Whop** (community + free starter atlas + tiered memberships) while enforcing cryptographic release integrity and fail-closed human governance over every money surface.

## Trigger boundaries

- **Activate when**: structuring digital product packaging, SHA-256 artifact manifests, Polar/Whop webhook verification, BYOK license-gated downloads, or Doctrine-0 human approval boundaries for checkout, pricing, and refund workflows.
- **Do not activate when**: running pre-SKU demand validation (`demand-signal-waitlist-funnels`) or executing live production pricing mutations autonomously (agents **stage** commerce configs; a named human operator **approves and activates**).

## Dual-rail digital commerce topology

Keep billing, VAT/GST tax remittance, and payment credentials out of your product database by delegating checkout to a Merchant-of-Record rail matched to the artifact:

| Dimension | Polar (`polar.sh`) | Whop (`whop.com`) |
|---|---|---|
| Best fit | CLI skill packs, private shadcn registry keys, GitHub repo/release entitlements, one-time playbooks (`USD 67`, `EUR 149`) | Free companion front door (`EUR 0` starter atlas), cohort labs, recurring community + resource hubs |
| Entitlement primitive | Cryptographic license key + downloadable release asset | Membership pass + scoped OAuth / webhook entitlement |
| BYOK posture | Buyer supplies their own LLM/cloud keys locally; zero vendor token resale | Buyer runs templates locally with their own API keys |

## Three non-waivable commerce invariants

### 1. Doctrine-0 human gate (`agents stage, humans execute`)

Agents may author product copy, compile release zip bundles, compute SHA-256 manifests, and write webhook/entitlement tests on an `agent/<harness>/<scope>` branch. **No agent ever**:
- Creates or mutates live production prices, discounts, tax codes, or payout rails via API.
- Executes refunds, wallet transfers, or live customer billing emails.
- Merges PRs touching checkout routes, pricing tables, or webhook secret handlers without human sign-off (`FRANK_PATHS` human gate).

Stage all SKU definitions in a declarative, reviewable manifest (`commerce/staged-offers.json`) where live activation requires human execution:

```json
{
  "schema": "starlight.staged-offer.v1",
  "offerSlug": "agentic-web-excellence-pack",
  "rail": "polar",
  "status": "staged-awaiting-human-activation",
  "proposedPrice": { "currency": "EUR", "amountMinor": 14900, "display": "EUR 149 one-time" },
  "byokDisclosure": "Runs locally in Claude Code, Codex, Cursor, and Antigravity using your own model credentials. Zero hosted token lock-in.",
  "deliverableManifest": "releases/agentic-web-excellence-pack-v1.0.0.manifest.json"
}
```

### 2. Deterministic SHA-256 artifact manifest before listing

Never sell a vague promise or an unverified zip archive. Every downloadable pack compiles a reproducible `manifest.json` recording exact file list, byte sizes, SPDX license, and SHA-256 digests so buyers (and CI) verify integrity immediately on download:

```typescript
// scripts/build-release-manifest.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export function buildReleaseManifest(packDir: string, version: string) {
  const MANIFEST_FILENAME = 'RELEASE_MANIFEST.json';
  const entries: Array<{ path: string; bytes: number; sha256: string }> = [];

  function walk(dir: string) {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      const relPath = relative(packDir, full).replace(/\\/g, '/');
      if (item.isDirectory()) {
        walk(full);
      } else if (relPath !== MANIFEST_FILENAME) {
        const buf = readFileSync(full);
        entries.push({
          path: relPath,
          bytes: statSync(full).size,
          sha256: createHash('sha256').update(buf).digest('hex'),
        });
      }
    }
  }

  walk(packDir);
  entries.sort((a, b) => a.path.localeCompare(b.path));

  const rootHash = createHash('sha256')
    .update(entries.map((e) => `${e.sha256}  ${e.path}`).join('\n'))
    .digest('hex');

  const manifest = {
    schema: 'starlight.release-manifest.v1',
    version,
    fileCount: entries.length,
    treeSha256: rootHash,
    files: entries,
  };

  writeFileSync(join(packDir, MANIFEST_FILENAME), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}
```

### 3. Signature-verified, idempotent webhook entitlement handler

Verify Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) against the raw request body (`await request.text()`, never re-serialized `request.json()`), reject timestamps older than `300 seconds` to prevent replay attacks, and deduplicate by `webhookId` in an idempotency ledger:

```typescript
// app/api/webhooks/polar/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';

function verifyStandardWebhook(rawBody: string, headers: Headers, base64Secret: string): boolean {
  const msgId = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const sigHeader = headers.get('webhook-signature');
  if (!msgId || !timestamp || !sigHeader) return false;

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false;

  const secretBytes = Buffer.from(base64Secret.replace(/^whsec_/, ''), 'base64');
  const signedPayload = `${msgId}.${timestamp}.${rawBody}`;
  const expected = createHmac('sha256', secretBytes).update(signedPayload).digest('base64');

  return sigHeader.split(' ').some((candidate) => {
    const [, value] = candidate.split(',');
    if (!value || value.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
  });
}

export async function POST(request: NextRequest) {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!verifyStandardWebhook(rawBody, request.headers, secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  // Idempotency key: request.headers.get('webhook-id')
  // Record PII-minimized entitlement receipt only; never log raw payment tokens.
  return NextResponse.json({ received: true }, { status: 200 });
}
```

## Failure modes to block

1. **Parsing JSON before signature check**: `JSON.stringify(await req.json())` alters key whitespace/ordering and breaks HMAC verification on every real Polar/Whop delivery.
2. **Undisclosed runtime costs**: every BYOK offer page must state explicitly which external accounts or API keys (for example, Anthropic/OpenAI key or free local Node 22 runtime) are required to run the artifact.
3. **Inline secret values**: reference `process.env.POLAR_WEBHOOK_SECRET` and `process.env.WHOP_WEBHOOK_SECRET` only; fail closed (`503`) if missing rather than falling back to a default string.
4. **Autonomous price or refund execution**: any PR modifying checkout amounts or billing webhooks must halt at draft/review for explicit human sign-off.

## Verification

Run [`references/checklist.md`](references/checklist.md) across manifest checksums, replay/tamper webhook tests, and human-gate path boundaries before requesting human review.

Built on SIP.
