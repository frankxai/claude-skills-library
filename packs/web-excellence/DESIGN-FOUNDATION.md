# Design foundation

The estate-wide contract for how a brand's visual system is held, and the list
of generated-UI signatures every site rules out. It sits under each brand's own
pack (`starlight-design-intelligence/brand-packs/*`) and each repo's
`design.md`: those decide the look; this decides how a look is kept from
drifting back to the model's defaults.

The thesis: AI slop is not bad taste, it is **no decision**. A purple halo, a
24px card corner, a fresh blur value per component are what a model writes when
nothing told it otherwise. A brand stays premium by deciding once, writing the
decision as tokens, and making every later deviation fail a check.

## 1. One source of tokens, three layers

| Layer | Holds | Read by |
|---|---|---|
| Primitives | the raw palette, families, the radius and blur scale (`--ink`, `--gold`, `--glass-blur`) | semantic aliases only |
| Semantic | intent (`surface`, `text-soft`, `accent`, `signal`, `danger`, `line`, `focus`) | components |
| Component | a class or a component's own custom properties | nothing else |

A component that writes a literal hex, a literal blur or a corner not on the
scale has created a fourth, undocumented layer. That is drift, and the linter
names it.

## 2. Material contract

Every brand declares its material in `.claude/ci/brand-lint.json`. The keys are
enforced by `ci/web-guidelines-lint.mjs` as a ratchet on added lines:

| Key | Decides | Generated-UI signature it rules out |
|---|---|---|
| `maxRadius` | the largest corner outside pills and circles | 16 to 28px "card" corners on every surface |
| `rawBlur` | glass is one token, not a value per component | `backdrop-filter: blur(18px)` written fresh in each file |
| `glowShadow` | depth comes from hairlines, fills and token shadows | the zero-offset coloured halo (`0 0 80px #8b5cf6`) |
| `gradientText` | headings are a solid colour | gradient-clipped headline |
| `bannedHex` | colours the brand has retired or never owned | Tailwind violet/indigo defaults, a past brand's accent |
| `maxFontFamilies` | the type budget, whole repo | a fourth family added for one page |

Start a key at what the repo ships today, then tighten it. A key that fails on
day one gets switched off; a ratchet that only stops new drift does not.

## 3. Always out

These fail review on every brand. The first four are lintable above; the rest
are judgment, checked in the `web-release-gate` audit phase.

- Purple-to-blue or violet gradients as identity, unless the brand pack owns them.
- Zero-offset halos and glows as a state signal.
- Soft large corners as the default surface.
- Glass on flat ground. Glass only over imagery or a moving field.
- Emoji as icons or bullets; sparkle glyphs standing in for a mark.
- A hero that is a centred headline, a gradient blob and two pill buttons.
- Three equal feature cards with an icon each.
- Stat rows with numbers nobody can source.
- `transition: all`, motion with no reduced variant, hover outside fine pointers.
- A local palette island: a page that defines its own `--mint` or `--violet`
  instead of reading the semantic tokens.

## 4. Premium, positively

Restraint is the visible half of a decision. What the strongest estate system
(Starlight) already does, and every brand should match in its own terms:

- **Type does the work.** Two families plus a mono, a fluid display scale with
  negative tracking and balanced wrapping, tabular numerals where numbers align.
  One display size per page.
- **Rules, not cards.** Lists are ruled rows with an index column. A border is
  1px and has a job.
- **One accent, one signal.** The accent marks the human or brand layer; the
  signal marks what the system measured. Neither is decoration.
- **Light has a source.** Imagery and one atmospheric field carry depth; UI
  surfaces stay flat.
- **Motion explains.** Entrances rise a short, fixed distance with one ease and
  one stagger; hovers change colour and nudge. Everything settles instantly
  under reduced motion.
- **Generative and agent surfaces show their state.** Streaming, tool calls,
  approvals and receipts are first-class components with explicit states
  (pending, running, needs-you, done, failed), mono for machine truth, and the
  human's key visible on every commit.

## 5. Marks

- Geometric construction from a small set of primitives; one silhouette that
  reads at 16px.
- Monochrome first. Colour is a second file, never the only one.
- No gradient inside the mark, no glow baked into the file, no sparkle glyph as
  a stand-in.
- SVG of record, plus a favicon set and an OG lockup generated from it. A raster
  is an export, never the source.
- Clear space and minimum size written next to the file, as Starlight's are.
- Liquid or 3D treatments of a mark are a surface (`liquid-logo`), shipped with
  a still of the same frame. The flat mark stays the identity.

## 6. Applying it to a site

1. Read the brand pack and the repo `design.md`. They win.
2. Write `.claude/ci/brand-lint.json` with today's numbers.
3. Run `node .claude/ci/web-guidelines-lint.mjs <files>` over the whole UI once
   to see the debt; fix the highest-traffic routes first.
4. Wire `--changed` into the repo's checks so the debt can only shrink.
5. Prove each visual change with `visual-proof` at 375, 768 and 1440.
