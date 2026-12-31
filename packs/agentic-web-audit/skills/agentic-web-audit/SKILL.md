---
name: agentic-web-audit
description: Audit a live website for human craft and agent readiness, with a score, evidence and a cited primary source for every check. Use when asked whether a site is ready for AI agents, whether it has llms.txt / Schema.org / MCP / A2A / WebMCP surfaces, or to score its design tokens, typography, accessibility, mobile and security headers in one pass.
---

# Agentic web audit

A live-site audit in one command. It fetches a page, its same-origin CSS and the
well-known endpoints agents look for, then scores three layers: human craft
(50%), agent readiness (30%) and governance and security (20%). Every check
cites a primary source fetched live; an unreachable source is marked
`UNVERIFIED`.

## Run it

```bash
node packs/agentic-web-audit/scripts/audit.mjs <url> --out <dir>
```

That writes `<dir>/audit.json` and `<dir>/report.html` and prints a summary.
Add `--mcp-url <url>` to send a real JSON-RPC `initialize` to a declared MCP
endpoint, `--fail-under <n>` to exit 1 below a score, and `--quiet` to suppress
the text summary. `--verify-sources` checks the cited sources alone.

Exit codes: `0` completed, `1` threshold missed or a cited source failed under
`--verify-sources`, `2` bad args or runtime failure.

## What the score means

Read the layers, not only the total. A 100 on human craft with a 30 on agent
readiness is a well-built site agents cannot use; the per-layer breakdown makes
that visible.

Checks are v0 heuristics grounded in the specs in `scripts/sources.mjs`:

- Human craft: CSS custom properties, font fallback stack, one `h1` plus `h2`
  structure, `lang`, title, image `alt`, form labels, `:focus-visible`,
  reduced-motion media query, mobile viewport, responsive media queries.
- Agent readiness: `llms.txt`, Schema.org JSON-LD, `robots.txt`, A2A
  `/.well-known/agent-card.json`, static WebMCP `modelContext` reference,
  RFC 9728 protected-resource metadata and MCP `WWW-Authenticate` challenge.
- Governance: HTTPS (loopback accepted for local previews), HSTS, CSP,
  Permissions-Policy, `security.txt`.

## Report findings honestly

- Name which source was `UNVERIFIED` when a source fetch fails; never quote a
  spec as verified from a failed fetch.
- Do not claim WCAG conformance from this score. It is a static heuristic scan
  without a layout or assistive-technology pass.
- Treat a missing surface as a finding with a remediation from the report, not
  as a defect without context. Confirm the site actually intends to be public
  to agents before recommending `llms.txt` or an agent card.
- Report the target URL, HTTP status, timestamp, score and layer scores exactly
  as emitted in `audit.json`.
