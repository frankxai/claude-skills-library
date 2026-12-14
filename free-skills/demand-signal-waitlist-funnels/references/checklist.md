# Demand-signal waitlist funnels verification checklist

## 1. Copy honesty and anti-dark-pattern rules

- [ ] Page states honestly that the product/tier is in pre-launch demand validation and links to any free open-source asset available right now.
- [ ] Zero fake countdown timers, fabricated queue numbers, artificial seat caps, or invented testimonials exist anywhere in the codebase.
- [ ] All headings, field labels, and submit CTAs (`"Join the waitlist"`, `"Skip and finish"`) use sentence case.

## 2. Two-step progressive persistence

- [ ] Step 1 persists `email` + `intentSlug` immediately on submit (`HTTP 201`) before rendering Step 2.
- [ ] Every question in Step 2 (`buyerRole`, `primaryUseCase`, `statedPriceBand`) is optional with a visible, keyboard-accessible skip button.
- [ ] Price band options write explicit currency codes (`EUR 0`, `EUR 29 to EUR 49`, `EUR 99 to EUR 199`, `EUR 299 plus`).

## 3. Security, privacy, and decision hygiene

- [ ] Hidden honeypot field (or Cloudflare Turnstile verification) silently neutralizes automated bot submissions without leaking error hints.
- [ ] `/api/demand-signal` exposes zero public `GET` listing routes and redacts raw email addresses from client logs and analytics events.
- [ ] Repo documents a 30-day numeric build-or-kill threshold using explicit `PAID_PRICE_BANDS`, reporting `answeredPriceCount` separately from `skippedPriceCount`.
