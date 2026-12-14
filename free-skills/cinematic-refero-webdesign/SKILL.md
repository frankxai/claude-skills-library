---
name: cinematic-refero-webdesign
description: "Engineer reference-locked, anti-slop web interfaces using Refero reference locks, semantic token role preservation, static-first React Server Component visual hierarchy, a single 120-240ms choreography budget, and prefers-reduced-motion storyboard parity. Use when designing flagship landing pages, product surfaces, or design systems that must avoid generic AI UI averaging."
license: MIT
metadata:
  version: "1.0.0"
---

# Cinematic Refero webdesign

Turn visual research into ship-grade, high-contrast web engineering by locking concrete structural references up front, preserving distinct token roles without averaging palettes into gray-purple mush, establishing hierarchy in zero-JS Server Components first, and restricting motion to one purposeful set-piece with full reduced-motion parity.

## Trigger boundaries

- **Activate when**: designing or rebuilding marketing pages, product launches, editorial showcases, or UI design systems where visual taste, reference locking, typographic rhythm, anti-slop discipline, and reduced-motion engineering are required.
- **Do not activate when**: modifying pure JSON API routes, database migrations, or CLI terminal output with no web UI surface.

## Why AI web UIs collapse into slop (and the engineering fix)

When an agent generates CSS without a reference lock, it averages its training distribution: centered 3-column icon cards, glowing violet-cyan gradients, 16px uniform padding everywhere, decorative blur orbs that tank GPU compositing, and staggered scroll-reveal fades on every paragraph. Fix the root cause with a four-stage deterministic protocol:

### Stage 1: Reference lock ledger (before writing JSX)

Lock **2 to 3 concrete references** (via Refero MCP screen/style lookup or named production benchmarks) and assign each reference **one non-overlapping structural job**. Never average two references on the same axis.

```yaml
# docs/design/reference-lock.yaml
surface: "agent-readiness-diagnostic-landing"
mode: "persuade-and-verify" # persuade | operate | read
reference_locks:
  layout_and_density:
    reference: "Linear Changelogs / Stripe Docs Split-Spec"
    rule: "Asymmetric 7:5 desktop grid; live diagnostic terminal above the fold on the right, single thesis headline + URL input on the left."
  typography_and_contrast:
    reference: "Editorial Swiss Technical (Instrument Serif + Geist + Geist Mono)"
    rule: "Display headline tracking -0.025em, line-height 0.98; tabular-nums on all readiness scores; AA 4.5:1 minimum body contrast."
  motion_set_piece:
    reference: "Single diagnostic scan beam + instant pillar receipt snap"
    rule: "One choreography unit; micro-transitions 120-240ms cubic-bezier(0.2, 0.7, 0.1, 1); zero scroll-jacking."
anti_signatures:
  - "No three equal glassmorphism feature cards with generic Lucide sparkles"
  - "No multi-stop neon purple/cyan hero radial gradients"
  - "No opacity:0 scroll-triggered fade-ins on reading copy"
```

### Stage 2: Semantic token roles (never raw hex scatter)

Define strict semantic surface and ink roles in CSS custom properties. Keep `surface-0` (canvas), `surface-1` (panel), and `surface-2` (elevated control) within a disciplined luminance staircase, and reserve `--accent` for **one focal action or live indicator per viewport**.

```css
/* app/tokens.css */
:root {
  --surface-0: #0b0c0e;
  --surface-1: #121417;
  --surface-2: #191c21;
  --border-subtle: rgba(238, 235, 226, 0.09);
  --border-strong: rgba(238, 235, 226, 0.18);
  --ink-primary: #eeeae2;      /* >= 14:1 on surface-0 */
  --ink-secondary: #b4afa5;    /* >= 7:1 on surface-0 */
  --ink-muted: #847f75;        /* >= 4.6:1 on surface-0 (WCAG AA compliant) */
  --accent: #d9be89;
  --accent-ink: #17130a;
  --ease-out-quart: cubic-bezier(0.2, 0.7, 0.1, 1);
  --dur-fast: 140ms;
  --dur-base: 220ms;
}
```

### Stage 3: Static-first RSC visual hierarchy

Build and inspect the entire page as a pure React Server Component (`zero client JS`) at `375px`, `768px`, and `1440px` **before** adding any `'use client'` motion island:

1. **Sentence-case headings and CTAs**: write `"Run readiness audit"` instead of `"RUN READINESS AUDIT"` or `"Next-Gen Autonomous Platform"`.
2. **Exact code overlays for metrics and diagrams**: render charts, scorecards, terminal transcripts, and badges as crisp HTML/SVG DOM with `font-variant-numeric: tabular-nums`—never bake text or numbers into raster hero images.
3. **Above-the-fold proof**: show a real artifact (an inspectable HTTP diff, a live interactive diagnostic, or a deterministic terminal output) in the first viewport instead of abstract claims.

### Stage 4: Single set-piece motion (`120-240ms`) + reduced-motion storyboard parity

Budget **at most one** choreographed set-piece per view (for example, an interactive protocol state machine or specimen stack), keep all interactive feedback (`hover`, `focus-visible`, `dialog`, `tab` switch) inside `120ms–240ms` using `transform` and `opacity` only, and design an intentional static final-frame state for `prefers-reduced-motion: reduce`:

```tsx
// components/set-piece-frame.tsx
'use client';

import { useEffect, useState } from 'react';

export function useReducedMotionParity(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}
```

```css
/* Always preserve readable final state when motion is disabled */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

Note: never leave elements stuck at `opacity: 0` when JS fails or `prefers-reduced-motion: reduce` is active—default CSS state must be `opacity: 1; transform: none`, applying entrance offsets only inside progressive `@media (prefers-reduced-motion: no-preference)` blocks.

## Failure modes to block

1. **Reference averaging**: blending a brutalist monospace reference with a soft pastel SaaS reference into an incoherent midpoint.
2. **Muted-gray contrast failure**: setting `--ink-muted` to `#555` on `#111` (`2.3:1`), failing WCAG AA `4.5:1` legibility on metadata and captions.
3. **Layout-thrashing animations**: animating `height`, `top`, `left`, `margin`, or `backdrop-filter` blur radius during scroll.
4. **AI copy tells**: rhetorical contrast clichés (*"Not just X, it's Y"*), invented social proof counters, and vague prestige adjectives.

## Verification

Run the visual, accessibility, and motion gate in [`references/checklist.md`](references/checklist.md) across `375px`, `768px`, and `1440px` viewports before shipping.

Built on SIP.
