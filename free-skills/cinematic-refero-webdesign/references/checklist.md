# Cinematic Refero webdesign verification checklist

## 1. Reference lock and anti-averaging

- [ ] Decision ledger records 2–3 named references, each assigned to a distinct axis (layout/density, typography/contrast, motion set-piece).
- [ ] Zero generic 3-equal-card icon rows, neon purple-cyan radial hero washes, or rasterized text inside generated hero images.
- [ ] All public headings, labels, and button CTAs use sentence case and concrete verbs.

## 2. Static-first RSC and accessibility

- [ ] Page renders complete, legible hierarchy with JavaScript disabled (`opacity: 1` default; zero blank `opacity: 0` blocks).
- [ ] Body copy and muted metadata pass WCAG AA (`>= 4.5:1` normal text, `>= 3:1` large display text and UI borders).
- [ ] Numeric metrics, prices, and scores apply `font-variant-numeric: tabular-nums`.
- [ ] Responsive inspection passes at `375px`, `768px`, and `1440px` with zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) and `>= 44x44px` touch targets on mobile.

## 3. Motion budget and reduced-motion parity

- [ ] UI micro-interactions complete within `120ms–240ms` and animate only `transform` or `opacity`.
- [ ] At most one choreographed set-piece exists above the fold; zero scroll-jacking.
- [ ] Emulating `prefers-reduced-motion: reduce` displays the complete, high-contrast final storyboard frame immediately without broken layout or missing callouts.
