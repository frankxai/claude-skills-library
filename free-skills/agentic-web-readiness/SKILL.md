---
name: agentic-web-readiness
description: "Implement and audit the six-pillar agent-ready web discovery stack on Next.js and edge sites: llms.txt index, Accept text/markdown content negotiation with Vary headers, RFC 9727 /.well-known/api-catalog and HTTP Link relations, A2A /.well-known/agent-card.json, MCP Server Card /.well-known/mcp.json, JSON-LD @graph, and explicit AI crawler robots.txt policies. Use when making a website discoverable by AI agents, auditing agent readiness, or building Ora and Vercel agent-ready endpoints."
license: MIT
metadata:
  version: "1.0.0"
---

# Agentic web readiness

Make a public web property legible, negotiable, and verifiable for autonomous agents, answer engines, and MCP clients without degrading human rendering or leaking private operational routes.

## Trigger boundaries

- **Activate when**: implementing or auditing `llms.txt`, `Accept: text/markdown` content negotiation, RFC 9727 `/.well-known/api-catalog`, HTTP `Link` discovery headers, A2A `/.well-known/agent-card.json`, MCP Server Card `/.well-known/mcp.json`, JSON-LD `@graph` entity schemas, or AI crawler `robots.txt` directives.
- **Do not activate when**: building in-page browser tool execution (`webmcp-browser-tools`), headless client state bridges (`vercel-ui-sdk-agent-bridge`), or paid checkout webhooks (`polar-whop-human-gated-commerce`).

## Six-pillar discovery architecture

An agent-ready site serves deterministic machine contracts alongside human HTML:

| Pillar | Endpoint or header | Standards contract | Primary consumer |
|---|---|---|---|
| 1. Markdown index | `/llms.txt` and `/llms-full.txt` | Plain UTF-8 Markdown (`text/markdown; charset=utf-8`) | Coding agents, RAG fetchers |
| 2. Content negotiation | `Accept: text/markdown` + `Vary: Accept` | Clean Markdown twin of public HTML pages | CLI fetchers, LLM browsers |
| 3. API catalog | `/.well-known/api-catalog` + `Link` header | RFC 9727 (`application/linkset+json`, `rel="api-catalog"`) | API-aware agents |
| 4. Agent card | `/.well-known/agent-card.json` | Agent-to-Agent (A2A) capability and auth manifest (`supportedInterfaces`) | Multi-agent routers |
| 5. MCP server card | `/.well-known/mcp.json` | Remote/local MCP transport, tools, and scopes | MCP hosts and registries |
| 6. Entity + crawl policy | `<script type="application/ld+json">` + `/robots.txt` | Schema.org `@graph` + explicit bot user-agent rules | Search and answer engines |

## Implementation workflow (Next.js 16 App Router)

### 1. Serve `/llms.txt` from the canonical route registry

Generate `/llms.txt` dynamically from the same route manifest that powers `app/sitemap.ts` so deleted routes never linger as 404 traps. Remember Next.js 16 Turbopack route collision rules: if `app/robots.ts` or `app/sitemap.ts` exists, never create a sibling `page.tsx` under the same segment.

```typescript
// app/llms.txt/route.ts
import { NextResponse } from 'next/server';

const DOCS = [
  { title: 'Platform architecture', path: '/docs/architecture', summary: 'Runtime boundaries and edge deployment topology.' },
  { title: 'Public API reference', path: '/docs/api', summary: 'REST and MCP endpoints with rate limits.' },
];

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const lines = [
    '# Acme Platform',
    '',
    '> Deterministic developer infrastructure for autonomous software teams.',
    '',
    '## Core documentation',
    ...DOCS.map((d) => `- [${d.title}](${origin}${d.path}): ${d.summary}`),
    '',
    '## Machine discovery',
    `- [API catalog](${origin}/.well-known/api-catalog): RFC 9727 linkset manifest.`,
    `- [Agent card](${origin}/.well-known/agent-card.json): A2A capability card.`,
    `- [MCP server card](${origin}/.well-known/mcp.json): MCP transport metadata.`,
  ];

  return new NextResponse(lines.join('\n') + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      'X-Markdown-Tokens': String(Math.ceil(lines.join('\n').length / 4)),
    },
  });
}
```

### 2. Negotiate `Accept: text/markdown` without CDN cache poisoning

When middleware rewrites HTML requests carrying `Accept: text/markdown` to an internal Markdown renderer, every response on that URL **must** emit `Vary: Accept` and RFC 8288 `Link` discovery headers. Without `Vary: Accept`, an edge CDN caches the Markdown payload and serves raw Markdown to human browsers.

```typescript
// middleware.ts
import { NextRequest, NextResponse } from 'next/server';

const DISCOVERY_LINKS = [
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</llms.txt>; rel="service-doc"; type="text/markdown"',
  '</.well-known/mcp.json>; rel="mcp-server"; type="application/json"',
].join(', ');

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/') || pathname.startsWith('/_next/') || pathname.includes('.')) {
    return NextResponse.next();
  }

  const accept = request.headers.get('accept') ?? '';
  const wantsMarkdown =
    accept.includes('text/markdown') &&
    !accept.includes('text/html');

  const response = wantsMarkdown
    ? NextResponse.rewrite(new URL(`/api/markdown-mirror?path=${encodeURIComponent(pathname)}`, request.url))
    : NextResponse.next();

  response.headers.set('Vary', 'Accept');
  response.headers.set('Link', DISCOVERY_LINKS);
  return response;
}
```

### 3. Publish RFC 9727 `/.well-known/api-catalog`

Use media type `application/linkset+json` (RFC 9264 / RFC 9727) so agents locate OpenAPI specs, documentation, and health endpoints in one round-trip:

```typescript
// app/.well-known/api-catalog/route.ts
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const linkset = {
    linkset: [
      {
        anchor: `${origin}/api/v1`,
        'service-desc': [{ href: `${origin}/api/v1/openapi.json`, type: 'application/openapi+json' }],
        'service-doc': [{ href: `${origin}/docs/api`, type: 'text/html' }],
        status: [{ href: `${origin}/api/health`, type: 'application/json' }],
      },
    ],
  };

  return new NextResponse(JSON.stringify(linkset, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/linkset+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
```

### 4. Publish A2A `/.well-known/agent-card.json` and MCP `/.well-known/mcp.json`

Declare only live, authenticated endpoints. Publish the canonical A2A discovery path `/.well-known/agent-card.json` using `supportedInterfaces` (legacy `/.well-known/agent.json` may mirror it if older clients require it, never as a replacement). Never advertise aspirational tools, private admin routes, or internal repository URLs.

```typescript
// app/.well-known/mcp.json/route.ts
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    mcpVersion: '2026-07-28',
    name: 'acme-public-docs',
    description: 'Read-only documentation search and schema lookup.',
    transports: [
      {
        type: 'streamable-http',
        url: `${origin}/api/mcp`,
        authentication: { type: 'none' },
      },
    ],
    capabilities: { tools: true, resources: true, prompts: false },
  });
}
```

### 5. Emit canonical JSON-LD `@graph` and explicit `robots.txt`

Embed a single server-rendered `<script type="application/ld+json">` linking `Organization`, `WebSite`, and `SoftwareApplication` via stable `@id` fragment URIs (`#organization`, `#website`). In `app/robots.ts`, separate search/citation bots (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`) from bulk training crawlers (`GPTBot`, `ClaudeBot`, `CCBot`) according to the site owner's explicit policy, and always disallow `/api/internal/`, `/admin/`, and checkout session callbacks.

## Failure modes to block

1. **Missing `Vary: Accept` header**: causes CDN poisoning where human visitors download or render raw Markdown after an agent visit.
2. **HTML shell returned for `/.well-known/*`**: catch-all `[...slug]` routes intercepting `.well-known` paths and returning `200 text/html` instead of JSON or `404`.
3. **Private leakage in `/llms.txt`**: listing staging hosts, private GitHub URLs, or authenticated routes that return `401`/`404` to external agents.
4. **Browser-mixed negotiation**: rewriting when `Accept` contains `text/html,application/xhtml+xml,*/*`—only negotiate Markdown when `text/markdown` is explicitly preferred or `text/html` is absent.

## Verification

Run the full readiness audit in [`references/checklist.md`](references/checklist.md) against local or preview deployments before merging. Every advertised URL inside `llms.txt`, `api-catalog`, `agent-card.json`, and `mcp.json` must resolve with HTTP `200` and its declared `Content-Type`.

Built on SIP.
