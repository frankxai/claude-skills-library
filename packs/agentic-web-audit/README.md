# agentic-web-audit

Scores a live site on the two layers a modern web presence needs to satisfy at
once — human craft and machine readability — plus the governance signals that
make the machine layer safe.

One command fetches the page, its same-origin stylesheets and the well-known
endpoints an agent looks for, then emits a machine-readable JSON result and a
self-contained HTML report. No install, no browser, no npm dependencies.

## Why

A site can look finished to a person and be invisible to an agent: no
`llms.txt`, no Schema.org, no A2A card, no way for an MCP client to discover
which authorization it needs. The reverse also happens: a well-indexed surface
with no design tokens, no visible focus ring and a missing viewport tag.
Existing audits usually measure one of those halves. This one measures both and
keeps them separate so a high score on one cannot hide a zero on the other.

## What it checks

22 base checks across three weighted layers, plus one optional live MCP probe
when `--mcp-url` is passed:

| Layer | Weight | Checks |
|---|---|---|
| Human craft | 50% | CSS custom-property tokens, typography fallback, heading outline, `lang`, title length, image alt text, form label association, `:focus-visible`, reduced motion, mobile viewport, width-based media queries |
| Agent readiness | 30% | `llms.txt`, Schema.org JSON-LD, `robots.txt`, A2A 1.0.0 agent card (`/.well-known/agent-card.json`, required fields validated), static WebMCP `modelContext` scan, RFC 9728 protected-resource metadata, optional live MCP `initialize` probe via `--mcp-url` |
| Governance & security | 20% | HTTPS or trustworthy loopback origin, HSTS, CSP effective script policy, Permissions-Policy feature allowlist, `security.txt` with Contact and unexpired Expires |

Every check names a primary source in `scripts/sources.mjs` — W3C specs, RFCs,
WHATWG HTML, schema.org, llmstxt.org, the A2A and WebMCP specs, MCP
authorization. Each cited URL is fetched during the audit. A source that does
not answer HTTP 200 is marked `UNVERIFIED` in the report and its check carries
that caveat. Run `--verify-sources` on its own to check the registry.

## Run it

Requires Node 20+ (global `fetch`).

```bash
node packs/agentic-web-audit/scripts/audit.mjs https://example.com
node packs/agentic-web-audit/scripts/audit.mjs https://example.com --out ./reports/example
node packs/agentic-web-audit/scripts/audit.mjs https://example.com --json audit.json --html report.html
node packs/agentic-web-audit/scripts/audit.mjs https://example.com --mcp-url https://example.com/mcp --fail-under 80
node packs/agentic-web-audit/scripts/audit.mjs --verify-sources
```

Exit codes: `0` audit completed, `1` `--fail-under` threshold missed (or a cited
source is unreachable under `--verify-sources`), `2` usage or runtime error.

Useful flags: `--no-source-check` skips the live source fetch and marks every
source unverified; `--timeout <ms>` sets the per-request timeout (default
15000); `--quiet` suppresses only the text summary, never the files.

## What the report contains

- Overall score and grade, with each layer scored separately (50 / 30 / 20).
- Every check with status, evidence from the fetched page, remediation, source
  title and URL, and the live-verification badge.
- A source table listing all 20 cited primary sources with HTTP status and time.
- Method and limits, including what v0 does not measure.

The HTML report is one file: system fonts, inline CSS, light and dark scheme,
no JavaScript, no trackers, no external requests.

## Limits worth knowing

- Scoring reads the served HTML, inline and linked same-origin CSS, and the
  well-known endpoints. No headless browser layout pass runs in v0, so colour
  contrast, tap-target size, clipping and runtime-injected DOM are not measured.
- The WebMCP check is a static scan for `modelContext`; tools registered from
  external modules can be missed.
- Thresholds are Starlight v0 heuristics, not conformance verdicts. WCAG 2.2
  conformance needs manual and assistive-technology testing.
- The A2A and MCP authorization checks report whether the discovery surface is
  published and well-formed against the cited schema or RFC. They do not prove
  the endpoint behind it works; use `--mcp-url` for a live `initialize` probe
  (a 401 must carry `resource_metadata` in `WWW-Authenticate`).
- Security headers are parsed for effect, not presence: a CSP allowing `*`,
  `'unsafe-inline'` or `'unsafe-eval'` in its script policy fails, as does a
  Permissions-Policy that wildcards or omits camera, microphone or geolocation.
- `robots.txt` Sitemap absence is reported as information only; RFC 9309 treats
  Sitemap as an "other record".

## Verify

```bash
node --test packs/agentic-web-audit/tests/audit.test.mjs   # local fixtures only
node packs/agentic-web-audit/scripts/audit.mjs --verify-sources
```

Tests use local HTTP fixtures and `node:test`; nothing in the suite touches the
public internet.

## Layout

```
scripts/sources.mjs   primary-source registry and specFor()
scripts/checks.mjs    context fetch, 22 base checks (+1 optional MCP probe), scoring
scripts/report.mjs    self-contained HTML report renderer
scripts/audit.mjs     CLI, source verification, optional MCP probe
skills/agentic-web-audit/SKILL.md   agent-facing instructions
tests/audit.test.mjs  node:test suite
```
