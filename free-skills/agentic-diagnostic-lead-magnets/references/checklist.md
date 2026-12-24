# Agentic diagnostic lead magnets verification checklist

## 1. SSRF and DoS hardening (if edge probing is enabled)

- [ ] Rejects non-HTTPS schemes (`http:`, `file:`, `gopher:`, `data:`), non-443 ports, `localhost`, and `.internal` / `.local` domains.
- [ ] Resolves DNS records before connecting and blocks RFC 1918, loopback (`127.0.0.0/8`, `::1`), link-local/IMDS (`169.254.0.0/16`, `fe80::/10`), and CGNAT (`100.64.0.0/10`) IP addresses.
- [ ] Sets `redirect: "manual"`, per-check timeout `<= 4000ms`, response byte cap `<= 64 KB`, and per-IP rate limiting.
- [ ] Offers a zero-backend client-side fallback (paste `curl -sI` headers / `<head>` snippet) so offline or staging sites can still self-score.

## 2. Diagnostic accuracy (zero soft-200 false positives)

- [ ] `/.well-known/api-catalog` only passes when `Content-Type` includes `linkset+json` or valid JSON containing `linkset`.
- [ ] `/.well-known/mcp.json` and `/.well-known/agent-card.json` fail if an SPA catch-all returns `text/html`.
- [ ] `Accept: text/markdown` check fails unless `Vary` includes `Accept`.

## 3. Value-before-capture UX

- [ ] Full numeric score (`0–100`), per-pillar evidence receipts, and downloadable/copyable `AGENT-READY-KIT` render before any email input is requested.
- [ ] Optional email capture clearly states what will be sent (such as CI workflow pack or drift monitor) and never uses fake urgency timers.
