# Polar and Whop human-gated commerce verification checklist

## 1. Fail-closed Doctrine-0 human gates

- [ ] No agent script or CI workflow calls live Polar/Whop write APIs to mutate prices, issue refunds, create coupons, or activate live checkout SKUs.
- [ ] Offer configuration sits in a staged, Git-tracked JSON manifest marked `staged-awaiting-human-activation`.
- [ ] PRs touching checkout routes, pricing copy, or webhook handlers are flagged for explicit human review and never auto-merged.

## 2. Deliverable integrity and BYOK transparency

- [ ] Deliverable bundle includes `RELEASE_MANIFEST.json` with deterministic per-file and tree SHA-256 checksums.
- [ ] Offer copy states exact runtime prerequisites, BYOK key expectations, license terms, and explicit currency pricing (`EUR 0`, `USD 67`, `EUR 149`).
- [ ] Free companion tier (such as `EUR 0` starter atlas on Whop) delivers complete standalone utility rather than crippled broken files.

## 3. Webhook security and idempotency

- [ ] Webhook route reads raw text (`await request.text()`), verifies HMAC-SHA256 with `timingSafeEqual`, and rejects timestamps outside a 300-second window.
- [ ] Missing `POLAR_WEBHOOK_SECRET` or `WHOP_WEBHOOK_SECRET` fails closed (`503` or startup error) with zero hardcoded fallback secrets.
- [ ] Duplicate deliveries of the same `webhook-id` execute idempotently without double-granting or crashing.
