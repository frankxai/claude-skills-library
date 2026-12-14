# Agentic web readiness verification checklist

Use this checklist to verify all six pillars on a running preview or production origin.

## 1. HTTP header and content-negotiation checks

- [ ] `curl -sI https://<host>/` includes `Vary: Accept` (case-insensitive token match).
- [ ] `curl -sI https://<host>/` includes `Link` header containing `rel="api-catalog"`.
- [ ] `curl -sI -H "Accept: text/html,application/xhtml+xml" https://<host>/` returns `Content-Type: text/html`.
- [ ] `curl -sI -H "Accept: text/markdown" https://<host>/` returns `Content-Type: text/markdown` and `Vary: Accept`.

## 2. Discovery file contract checks

- [ ] `GET /llms.txt` returns `200`, `Content-Type: text/markdown`, starts with `# <Site Name>`, and contains zero private repo links or localhost origins.
- [ ] `GET /.well-known/api-catalog` returns `200`, `Content-Type: application/linkset+json`, and valid RFC 9727 `linkset` array.
- [ ] `GET /.well-known/agent-card.json` returns `200`, `Content-Type: application/json`, with `name`, `supportedInterfaces`, `version`, and `capabilities`.
- [ ] `GET /.well-known/mcp.json` returns `200`, `Content-Type: application/json`, declaring live transport URLs and authentication mode.
- [ ] Every `href` and `url` inside all four discovery documents returns HTTP `200` (no dead OpenAPI or doc paths).

## 3. Structured data and crawler governance

- [ ] View-source HTML (without client JS execution) contains `<script type="application/ld+json">` with `@context: "https://schema.org"` and `@graph`.
- [ ] `GET /robots.txt` explicitly declares rules for `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, and `GPTBot`, and points to `Sitemap: https://<host>/sitemap.xml`.
- [ ] Unimplemented `.well-known` paths return a clean `404`, not a soft-200 SPA shell.
