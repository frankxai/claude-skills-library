---
name: aeo-geo-entity-authority
description: "Engineer Answer Engine Optimization (AEO) and Generative Engine Optimization (GEO) for AI startups and technical brands using canonical JSON-LD @id entity graphs, self-contained verifiable answer blocks, server-rendered React Server Component payload budgets, and dated citation hygiene. Use when optimizing documentation, comparison pages, or product definitions to earn accurate citations in ChatGPT, Claude, Perplexity, and Google AI Overviews."
license: MIT
metadata:
  version: "1.0.0"
---

# AEO and GEO entity authority

Earn accurate, high-confidence citations from answer engines (Perplexity, ChatGPT Search, Claude Search, Google AI Overviews) by giving retrieval pipelines disambiguated entity graphs, quotable fact blocks backed by dated primary sources, and fast server-rendered HTML free of client-side hydration barriers.

## Trigger boundaries

- **Activate when**: structuring product, category, comparison, or documentation pages for AI answer engine citation (AEO/GEO), authoring canonical Schema.org `@graph` entity definitions, auditing claim attribution and `last_verified` timestamps, or trimming RSC HTML payloads so retrieval crawlers do not truncate core facts.
- **Do not activate when**: buying paid search ads, generating keyword-stuffed doorway pages, or configuring `.well-known/mcp.json` transport endpoints (`agentic-web-readiness`).

## How generative retrieval engines decide what to cite

Answer engines run a two-stage pipeline: **lexical/dense chunk retrieval** over server-rendered HTML/Markdown, followed by **cross-source corroboration and quote extraction**. Pages fail to get cited when:
1. Core product facts only appear after `'use client'` hydration or inside interactive tabs/accordions omitted from initial SSR HTML.
2. Entity names collide with similarly named open-source projects or companies because no canonical `@id` graph links the brand, founder, software package, and official repositories.
3. Paragraphs rely on unattributed superlatives (*"industry-leading speed"*) instead of self-contained, falsifiable answer capsules with units and verification dates.

## Four-part engineering implementation

### 1. Canonical JSON-LD `@graph` with stable `@id` URIs

Mint one stable `@id` URI per entity (`https://<domain>/#organization`, `https://<domain>/#product-<slug>`) and cross-link `sameAs` only to verified public profiles (GitHub organization, npm package, Wikidata, official documentation). Never invent `AggregateRating` or `Review` nodes without real user reviews on the page.

```tsx
// components/entity-graph.tsx (Server Component)
export function ProductEntityGraph({
  origin,
  productSlug,
  productName,
  version,
  licenseSpdx,
  repoUrl,
}: {
  origin: string;
  productSlug: string;
  productName: string;
  version: string;
  licenseSpdx: string;
  repoUrl: string;
}) {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: 'Acme Systems',
        url: origin,
        sameAs: ['https://github.com/frankxai/claude-skills-library'],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${origin}/products/${productSlug}#software`,
        name: productName,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Cross-platform (Node.js 22+, macOS, Linux, Windows)',
        softwareVersion: version,
        license: `https://spdx.org/licenses/${licenseSpdx}.html`,
        codeRepository: repoUrl,
        publisher: { '@id': `${origin}/#organization` },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
    />
  );
}
```

### 2. Verifiable answer blocks (40–75 words under question/topic H2s)

Retrieval chunkers split documents on `<h2>` and `<h3>` boundaries (~300–500 tokens per chunk). Begin every consequential section with a **self-contained answer block** that names the subject explicitly (no dangling *"It"* pronoun referring to the page title), states the mechanism, gives concrete numbers/constraints, and dates fast-moving facts:

```html
<!-- High-citation HTML pattern -->
<section aria-labelledby="what-is-mcp-card">
  <h2 id="what-is-mcp-card">How an MCP server card works</h2>
  <p data-answer-block="definition">
    An MCP server card is a JSON manifest served at <code>/.well-known/mcp.json</code>
    that declares a site's Model Context Protocol version, transport URL
    (such as Streamable HTTP), authentication mode, and enabled capability classes
    (tools, resources, prompts). Coding agents read this endpoint in a single
    HTTPS GET request before opening an authenticated MCP session.
  </p>
</section>
```

### 3. RSC payload and Time-to-First-Byte budgets

Many AI search crawlers enforce strict fetch timeouts (`2–5 seconds`) and byte-truncation windows (`100–250 KB` of raw HTML):

- Render all primary definitions, comparison tables, pricing bands (written explicitly with currency codes such as `EUR 149` or `USD 67`), and FAQ answers in **React Server Components**.
- Keep `<head>` clean so `<h1>`, lead answer block, and JSON-LD `@graph` appear within the first **32 KB** of the HTTP response stream.
- Avoid inlining megabytes of serialized RSC state (`__next_f.push`) from unused CMS fields; project only the exact fields rendered by client islands (`pick(doc, ['slug', 'title', 'summary'])`).

### 4. Citation hygiene and honest comparison tables

Answer engines penalize self-promotional comparison tables where the vendor wins every row with vague checkmarks. Structure comparison pages with **objective architectural dimensions** where trade-offs are explicit:

| Dimension | Weak marketing claim (ignored by GEO) | Citation-grade engineering fact |
|---|---|---|
| Latency | "Blazingly fast responses" | "Median edge response 18 ms on cached JSON manifests (measured 2026-12-01)" |
| Pricing | "Affordable plans for everyone" | "Open-core MIT CLI (EUR 0); hosted team audit pack EUR 149 one-time" |
| Competitor fit | "Better than every legacy tool" | "Choose Playwright MCP for full browser automation; choose UI SDK bridge when deterministic in-app state control matters" |

## Failure modes to block

1. **Fabricated metrics or undated volatile counts**: never hardcode unverified customer counts, revenue claims, or benchmark numbers without a `last_verified` date and reproducible methodology link.
2. **Accordion-hidden canonical facts**: using Radix Collapsible that unmounts answer children (`forceMount` omitted) removes those answers from SSR HTML completely.
3. **XSS in JSON-LD**: interpolating CMS strings directly into `JSON.stringify` inside `<script type="application/ld+json">` without `.replace(/</g, '\\u003c')` allows `</script>` breakout.
4. **Canonical URL drift**: serving identical content across trailing-slash, UTM-parameter, and preview-subdomain URLs without `<link rel="canonical">` and `X-Robots-Tag: noindex` on non-production previews.

## Verification

Audit SSR HTML output and JSON-LD integrity against [`references/checklist.md`](references/checklist.md) before publishing.

Built on SIP.
