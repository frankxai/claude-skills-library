# Build order for visual work

Fixed order. Skipping a step is the defect.

1. **Buyer and bar.** Who this is for, what they use today, three current references this must beat on one named dimension each. Opened this week, not remembered.
2. **Scene brief, then static.** Page spec, then composition. Typography and spacing carry the design before any motion exists.
3. **Motion second.** Every animated element has a reason in the brief. `prefers-reduced-motion` is a first-class path, not a fallback added at the end.
4. **Phone first.** Check on a real device profile before desktop polish.
5. **Refinement pass.** A separate pass whose only job is to cut words, tighten spacing, fix hierarchy, remove sections.
6. **Critique.** A different model or provider reads it as a skeptical buyer. Fix what it finds.

## Never ship

- `100vh` in an app shell; use `100dvh`.
- Hover styles outside `@media (hover: hover)`.
- `maximum-scale=1` or `user-scalable=no`.
- A gradient stack that came from a generator default rather than the brand pack.
- A section with nothing true to say, kept because the template had it.

## Output

Every visual asset carries its prompt sidecar. Every generated image records model, seed and prompt next to the file.
