---
name: agentic-diagnostic-lead-magnets
description: "Build interactive, SSRF-safe agent readiness diagnostics and scorecards (inspired by Ora and isitagentready) that deliver an immediate, machine-verifiable AGENT-READY-KIT remediation bundle before optional email capture. Use when designing technical lead magnets, interactive URL audit funnels, or copy-pasteable agent remediation generators."
license: MIT
metadata:
  version: "1.0.0"
---

# Agentic diagnostic lead magnets

Replace gated PDF lead magnets with an interactive engineering diagnostic that inspects a visitor's public URL (or pasted headers/HTML in zero-backend offline mode), scores concrete technical readiness across deterministic checks, and generates a tailored, copy-pasteable **`AGENT-READY-KIT`** remediation bundle *before* asking for an email address.

## Trigger boundaries

- **Activate when**: building interactive readiness scanners, technical audit scorecards, or developer lead-generation funnels that output ready-to-commit artifacts (`llms.txt`, `api-catalog`, `robots.txt`, prompt packs) with optional email follow-up for drift monitoring or full PDF/CI pack delivery.
- **Do not activate when**: building pre-launch product waitlists (`demand-signal-waitlist-funnels`) or paid checkout fulfillment (`polar-whop-human-gated-commerce`).

## Value-before-capture funnel architecture

Developers bounce immediately when an audit tool hides their score behind an email wall. High-converting technical funnels invert the sequence:

1. **Instant input (`0 friction`)**: accept a public HTTPS domain (or let air-gapped teams run a 100% client-side offline audit by pasting `curl -sI` headers + `<head>` HTML, requiring zero backend storage).
2. **Deterministic 6-pillar scorecard (`0–100`)**: show exact HTTP status codes, missing headers (`Vary: Accept`, `Link`), and byte counts—never vague letter grades without evidence.
3. **Ungated `AGENT-READY-KIT` generator**: synthesize bespoke starter files (`llms.txt`, `/.well-known/api-catalog`, `/.well-known/mcp.json`, and a coding-agent fix prompt pre-filled with the scanned domain's real title and missing pillars) ready to copy or download immediately.
4. **Honest email capture upgrade**: offer optional email sign-up for *ongoing value*—such as weekly regression alerts, a CI GitHub Action workflow pack, or a benchmark comparison report—with explicit consent and zero dark patterns.

## Critical security gate: SSRF-hardened edge prober

Any URL scanner that fetches user-supplied domains on a server or edge function is a high-value **Server-Side Request Forgery (SSRF)** target. Never validate DNS and then hand a plain URL string to `fetch()`—a DNS-rebinding attacker can swap the answer between `lookup()` and socket connect (TOCTOU). Either pin the validated IP directly into a connection-bound custom `lookup` callback (preserving TLS SNI `servername: url.hostname`) or run inside an edge Worker runtime with platform-enforced private-CIDR egress blocking:

```typescript
// lib/ssrf-safe-probe.ts
import { lookup } from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';

const PRIVATE_IPV4_CIDRS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./, // Cloud instance metadata (AWS/GCP/Azure IMDS)
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT / Tailscale
];

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return PRIVATE_IPV4_CIDRS.some((rx) => rx.test(ip));
  }
  const norm = ip.toLowerCase();
  return (
    norm === '::1' ||
    norm.startsWith('fc') ||
    norm.startsWith('fd') ||
    norm.startsWith('fe80:') ||
    norm.startsWith('::ffff:127.') ||
    norm.startsWith('::ffff:169.254.')
  );
}

export async function resolvePinnedPublicTarget(raw: string) {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only public HTTPS URLs can be probed.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Non-standard ports are refused.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Internal hostnames are refused.');
  }
  const records = await lookup(hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Resolved IP falls inside a reserved or private range.');
  }
  return { url: parsed, pinned: records[0] };
}

export async function probeWithPinnedDns(raw: string): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  const { url, pinned } = await resolvePinnedPublicTarget(raw);
  const MAX_BYTES = 65536;

  return new Promise((resolve, reject) => {
    let settled = false;
    const settleResolve = (value: { status: number; headers: Record<string, string | string[] | undefined>; body: string }) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const settleReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const req = https.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        servername: url.hostname, // Preserve TLS SNI & certificate verification
        lookup(_host, options, cb) {
          if (typeof options === 'function') {
            options(null, pinned.address, pinned.family);
            return;
          }
          if (options?.all) {
            cb(null, [{ address: pinned.address, family: pinned.family }]);
          } else {
            cb(null, pinned.address, pinned.family);
          }
        },
        headers: { 'User-Agent': 'AgentReadinessProbe/1.0' },
        timeout: 4000,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          settleReject(new Error(`Redirects are refused (manual policy: HTTP ${status}).`));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          total += chunk.length;
          if (total <= MAX_BYTES) {
            chunks.push(chunk);
          } else {
            settleReject(new Error('Response exceeded 64 KB byte cap'));
            res.destroy();
          }
        });
        res.on('end', () => {
          settleResolve({ status, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') });
        });
        res.on('error', settleReject);
        res.on('close', () => {
          if (!settled) settleReject(new Error('Response closed prematurely'));
        });
      }
    );
    req.on('timeout', () => {
      const err = new Error('Probe timed out after 4000ms.');
      settleReject(err);
      req.destroy(err);
    });
    req.on('error', settleReject);
    req.end();
  });
}
```

If using `fetch`, bind an explicit `undici.Agent({ connect: { lookup: pinnedLookup } })` dispatcher (or run inside an edge Worker runtime with platform-enforced private-CIDR egress blocking) and cap every read at `64 KB` so neither DNS rebinding nor upstream tarpits can bypass the guard.

## Deterministic 6-pillar scorer & `AGENT-READY-KIT` synthesizer

```typescript
// lib/score-agent-readiness.ts
export interface ProbeEvidence {
  origin: string;
  siteTitle: string;
  hasLlmsTxt: boolean;
  negotiatesMarkdown: boolean;
  hasVaryAccept: boolean;
  hasApiCatalog: boolean;
  hasAgentCard: boolean;
  hasMcpCard: boolean;
  hasJsonLdGraph: boolean;
}

export function scoreReadiness(ev: ProbeEvidence) {
  const checks = [
    { id: 'llms-txt', weight: 20, pass: ev.hasLlmsTxt, fixFile: 'public/llms.txt' },
    { id: 'markdown-negotiation', weight: 20, pass: ev.negotiatesMarkdown && ev.hasVaryAccept, fixFile: 'middleware.ts' },
    { id: 'rfc9727-api-catalog', weight: 15, pass: ev.hasApiCatalog, fixFile: 'app/.well-known/api-catalog/route.ts' },
    { id: 'a2a-agent-card', weight: 15, pass: ev.hasAgentCard, fixFile: 'app/.well-known/agent-card.json/route.ts' },
    { id: 'mcp-server-card', weight: 15, pass: ev.hasMcpCard, fixFile: 'app/.well-known/mcp.json/route.ts' },
    { id: 'jsonld-entity-graph', weight: 15, pass: ev.hasJsonLdGraph, fixFile: 'components/entity-graph.tsx' },
  ];

  const totalScore = checks.reduce((acc, c) => acc + (c.pass ? c.weight : 0), 0);
  const missing = checks.filter((c) => !c.pass);

  const agentPrompt = [
    `Implement the missing agent-readiness pillars for ${ev.siteTitle} (${ev.origin}):`,
    ...missing.map((m) => `- Add ${m.id} in ${m.fixFile} with HTTP 200 and spec-compliant Content-Type.`),
    'Verify Vary: Accept on all negotiated routes and run curl header assertions before opening a draft PR.',
  ].join('\n');

  return { totalScore, checks, missingCount: missing.length, agentReadyKitPrompt: agentPrompt };
}
```

## Failure modes to block

1. **Unvalidated `fetch(userUrl)`**: allows attackers to probe `https://169.254.169.254` or internal RFC 1918 admin services, or follow `302` redirects from a public domain into `127.0.0.1`. Re-validate every redirect hop or use `redirect: 'manual'`.
2. **Gating the score behind email**: destroys developer trust and shareability; give every diagnostic check and the starter `AGENT-READY-KIT` upfront at `EUR 0`.
3. **Fake progress spinners**: never pad a 300 ms diagnostic with a scripted 6-second *"Analyzing neural topology..."* fake delay; stream each real HTTP check result as soon as it resolves.
4. **Soft-200 false positives**: an SPA returning `200 text/html` for `/.well-known/mcp.json` must score `0` on the MCP pillar—always verify both status `200` **and** expected media type + JSON schema keys.

## Verification

Validate SSRF defenses, soft-200 detection, and kit output quality against [`references/checklist.md`](references/checklist.md).

Built on SIP.
