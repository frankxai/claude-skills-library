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

function ipv4FromWords(hi: number, lo: number): string {
  return `${(hi >>> 8) & 0xff}.${hi & 0xff}.${(lo >>> 8) & 0xff}.${lo & 0xff}`;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (octets.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = octets;
  return (
    a === 0 ||                                  // 0.0.0.0/8 ("this" network)
    a === 10 ||                                 // 10.0.0.0/8 (RFC 1918)
    (a === 100 && b >= 64 && b <= 127) ||       // 100.64.0.0/10 (CGNAT / Tailscale)
    a === 127 ||                                // 127.0.0.0/8 (loopback)
    (a === 169 && b === 254) ||                 // 169.254.0.0/16 (link-local / cloud IMDS)
    (a === 172 && b >= 16 && b <= 31) ||        // 172.16.0.0/12 (RFC 1918)
    (a === 192 && b === 168) ||                 // 192.168.0.0/16 (RFC 1918)
    (a === 198 && (b === 18 || b === 19)) ||    // 198.18.0.0/15 (benchmarking)
    a >= 224                                    // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast
  );
}

function parseIpv6Words(ip: string): number[] | null {
  const zoneIdx = ip.indexOf('%');
  const clean = (zoneIdx === -1 ? ip : ip.slice(0, zoneIdx)).toLowerCase();
  const halves = clean.split('::');
  if (halves.length > 2) return null;

  const parseSegmentList = (side: string, allowTrailingIpv4: boolean): number[] | null => {
    if (!side) return [];
    const parts = side.split(':');
    const words: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) return null;
      if (part.includes('.')) {
        if (!allowTrailingIpv4 || i !== parts.length - 1) return null;
        const octets = part.split('.').map((o) => (/^\d{1,3}$/.test(o) ? Number(o) : -1));
        if (octets.length !== 4 || octets.some((n) => n < 0 || n > 255)) return null;
        words.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
        words.push(Number.parseInt(part, 16));
      }
    }
    return words;
  };

  const hasCompression = halves.length === 2;
  const left = parseSegmentList(halves[0], !hasCompression);
  if (!left) return null;

  if (!hasCompression) {
    return left.length === 8 ? left : null;
  }

  const right = parseSegmentList(halves[1], true);
  if (!right || left.length + right.length >= 8) return null;

  const zeroCount = 8 - (left.length + right.length);
  return [...left, ...new Array<number>(zeroCount).fill(0), ...right];
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return isPrivateIpv4(ip);
  }
  const w = parseIpv6Words(ip);
  if (!w) return true; // Fail closed on malformed IP strings

  const isUnspecified = w.every((word) => word === 0);
  const isLoopback = w.slice(0, 7).every((word) => word === 0) && w[7] === 1;
  if (isUnspecified || isLoopback) return true; // ::/128 and ::1/128

  // IPv4-mapped (::ffff:0:0/96) and IPv4-compatible (::/96)
  if (w[0] === 0 && w[1] === 0 && w[2] === 0 && w[3] === 0 && w[4] === 0 && (w[5] === 0xffff || w[5] === 0)) {
    return isPrivateIpv4(ipv4FromWords(w[6], w[7]));
  }
  // NAT64 well-known prefix (64:ff9b::/96)
  if (w[0] === 0x0064 && w[1] === 0xff9b && w[2] === 0 && w[3] === 0 && w[4] === 0 && w[5] === 0) {
    return isPrivateIpv4(ipv4FromWords(w[6], w[7]));
  }
  // 6to4 (2002::/16) embeds IPv4 in bits 16..47
  if (w[0] === 0x2002) {
    return isPrivateIpv4(ipv4FromWords(w[1], w[2]));
  }

  return (
    (w[0] & 0xfe00) === 0xfc00 ||              // Unique-local (fc00::/7)
    (w[0] & 0xffc0) === 0xfe80 ||              // Link-local (fe80::/10)
    (w[0] === 0x2001 && w[1] === 0x0db8) ||    // Documentation (2001:db8::/32)
    (w[0] & 0xff00) === 0xff00                 // Multicast (ff00::/8)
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

export function probeWithPinnedDns(raw: string): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  const MAX_BYTES = 65536;
  const DEADLINE_MS = 4000;

  return new Promise((resolve, reject) => {
    let settled = false;
    let req: ReturnType<typeof https.request> | undefined;

    const settleResolve = (value: { status: number; headers: Record<string, string | string[] | undefined>; body: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadlineTimer);
      resolve(value);
    };
    const settleReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadlineTimer);
      req?.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    // Overall 4000ms wall-clock deadline covering DNS lookup, TLS handshake, and response streaming
    const deadlineTimer = setTimeout(() => {
      req?.destroy();
      settleReject(new Error('Probe exceeded 4000ms wall-clock deadline'));
    }, DEADLINE_MS);

    resolvePinnedPublicTarget(raw)
      .then(({ url, pinned }) => {
        if (settled) return;

        req = https.request(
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
            timeout: DEADLINE_MS,
          },
          (res) => {
            const status = res.statusCode ?? 0;
            if (status >= 300 && status < 400) {
              res.destroy();
              req?.destroy();
              settleReject(new Error(`Redirects disallowed during single-origin readiness probe (HTTP ${status})`));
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
                res.destroy();
                settleReject(new Error('Response exceeded 64 KB byte cap'));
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
          req?.destroy(err);
        });
        req.on('error', settleReject);
        req.end();
      })
      .catch(settleReject);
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
