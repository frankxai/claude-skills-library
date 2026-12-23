# Starlight Web Studio

A web design studio you install into Claude Code. Eleven specialist agents, a
graph that routes a site from audit to shipped page, a scanner that needs no
model, and a page gate that holds every agent-made page to Starlight living
design: liquid glass over a painted sky, sentence case, body text at 16px or
larger. It measures first, proposes with evidence, builds on a branch, and
hands the work to a critic from a different model provider and a verifier who
did not build it.

```bash
claude plugin marketplace add frankxai/claude-skills-library
claude plugin install starlight-web-studio@claude-skills-library
```

## What it does

| Command | What happens |
|---|---|
| `/studio <url or repo> [goal]` | The session becomes the director: signature brief, scout pass, a route, the right roles per phase, a decision with rejected options, build, critique, verify, hand-off. |
| `/studio-sweep [targets]` | Scans every property, ranks where an hour of work moves the most, sends the scout to the top three, writes proposals, opens draft PRs only for low-risk hygiene. |
| `/starlight-web-studio:studio-audit` | A workflow that audits many sites in parallel (measure, read copy and findability, critique) and ranks one proposal per site. Pass `{runId, targets: [{id, url, repo}]}`; `runId` names the evidence folder so runs never overwrite each other. |

Any harness or CI job can run the scripts directly:

```bash
node plugins/starlight-web-studio/bin/studio-doctor.mjs                            # what this machine can do: browser, second provider, companion skills
node plugins/starlight-web-studio/bin/studio-scan.mjs https://example.com          # markdown report
node plugins/starlight-web-studio/bin/studio-scan.mjs https://example.com --json   # exit 1 on any P0
node plugins/starlight-web-studio/bin/studio-scan.mjs http://localhost:3000 --allow-private   # private and loopback addresses are refused without it, on every redirect and sitemap hop
node plugins/starlight-web-studio/bin/studio-sweep.mjs --targets targets.json --out .studio/sweeps
node plugins/starlight-web-studio/bin/materials-gate.mjs <repo> [--json]         # DESIGN.md, gated refraction, renderer count per route, motion score; exit 1 on error
node plugins/starlight-web-studio/bin/page-gate.mjs <page.html | dir> [--root <site root>] [--json]   # living design rules on computed styles; exit 1 on error
```

The materials gate is a static scan of lexed source (strings and comments cannot satisfy it).
It fails a repo that has no `DESIGN.md` in the [open spec's](https://github.com/google-labs-code/design.md)
section order with tokens, that ships refraction with no gate call or import in the code
around it, whose route graph reaches two renderer modules (pages, layouts and parallel slots
together), whose renderer modules never reference visibility handling, that imports a motion
library with no valid motion score, or whose import graph it could not fully resolve. It does
not know whether a gate call prevents renderer creation, whether a poster paints first, or
how many renderers one module creates at runtime; those are the wrapper's and the eye pass's
job. The system is written up in [docs/living-materials-system-Claude-Fable-2026-10-20.md](docs/living-materials-system-Claude-Fable-2026-10-20.md).

## The page gate

`page-gate.mjs` is the check an agent runs before it publishes a page. The
`living-design-page` skill tells any agent making a page to load the materials
rules first, composite text and interface in code over approved stills, and run
this gate last. The gate needs no model, no browser and no install.

| Rule | Fails when |
|---|---|
| `no-uppercase` | any stylesheet or style attribute sets `text-transform: uppercase` or a small-caps variant, matched or not, directly or through a custom property |
| `caps-text` | copy is typed in capitals in the markup or in CSS `content` (an acronym passes) |
| `tracked-label` | a label has positive letter-spacing: a label tag, a label class name such as `eyebrow` or `badge`, or a short standalone line. Elsewhere it is the warning `tracked-text` |
| `label-above-heading` | a label sits directly above a heading, inside it as its first child, above its wrapper, or is written in front of it by `::before` |
| `body-text-16` | a paragraph, list item, inline text inside one, or any sentence of running text computes under 16px at 360, 768 or 1440 wide |
| `glass-nothing-behind` | a pane with `backdrop-filter` has an opaque fill of its own, or only flat colour behind it |
| `coverage` | the gate could not read, follow, match or resolve something a rule depends on |

It reads the page the way a browser does: a CSS tokenizer and block parser
(comments, strings, escapes, nesting, at-rules), an HTML tree builder, a
selector matcher with specificity, and a cascade with inheritance, custom
properties, `calc`, `clamp`, `@media` and `@layer`
([lib/](lib)). A rule in a comment or a string cannot fail it and cannot
satisfy it. Linked and imported stylesheets are followed; `--root` resolves
root-relative ones in a build folder.

Incomplete coverage is a failure. A remote stylesheet, CSS that a script writes
in the browser, a body that is empty until a script runs, an unterminated
comment, `:has()` or `@container` guarding a size, a value built on an
undefined custom property: each is a `coverage` error with the file and line,
and the page does not pass until the gate can read it.

What it does not do: run scripts, compute layout, or judge taste. "Behind" a
pane means an ancestor that paints an image or gradient, a positioned layer
earlier in the document, a shared grid cell, or a pinned or top-layer pane.
A stylesheet gated without its page is judged on `html`, `body` and bare
prose selectors only, and glass in it is a coverage error until the page is
gated. The eye rubric and the critic still decide whether the page is good.

Run on this plugin's own two example pages it reports ten `body-text-16`
errors (12px to 15px notes, step lists and footers) and nothing else. They
predate the 16px floor and are left as they are until someone can check the
fix by eye.

## The team

| Role | Model | Owns | Never does |
|---|---|---|---|
| site-scout | sonnet | evidence: scan, screenshots, eye rubric | propose or edit |
| audience-strategist | opus | the brief: buyer, job, three references to beat | design |
| art-director | opus | two or three genuinely different directions | decide |
| copy-chief | opus | every word a visitor reads | layout |
| search-strategist | sonnet | metadata, JSON-LD, crawler policy, sitemap | claim rankings |
| motion-director | opus | the motion score and its build | move before the still works |
| gpu-artist | opus | at most one WebGL or liquid-glass surface per page | ship GPU where CSS would do |
| media-producer | sonnet | prompt packets, assets, provenance | call a paid generator unapproved |
| site-builder | sonnet | static composition, components, draft PRs | merge |
| studio-critic | opus + second provider | the buyer's no | edit |
| release-verifier | sonnet | ship, revise or block, with evidence | fix what it finds |

The session running `/studio` is the director. Subagents cannot spawn subagents,
so orchestration stays in the main thread and the roles stay specialists.

## Routes through the graph

| Route | For | Roles |
|---|---|---|
| R1 sweep | no ask; find the next job | sweep, scout, director |
| R2 hygiene | metadata, JSON-LD, alt text, viewport | scout, search strategist or builder, verifier |
| R3 words | the page says too little or too much | scout, strategist, copy chief, critic, verifier |
| R4 page | a section or page needs a new composition | strategist, art director, copy chief, builder, critic, verifier |
| R5 flagship | a first screen that must stop people | all of R4, then motion, GPU and media, then critic and verifier |

A complete R4 run, every handoff kept, is in [examples/frankx-homepage](examples/frankx-homepage/README.md): signature, brief, three directions, decision, generated media with provenance, motion score, GSAP and liquid-glass prototype, a different-provider critique and the handoff.

## The scanner

`bin/studio-scan.mjs` reads what a crawler reads: server HTML, robots.txt,
llms.txt and the sitemap. Six dimensions, five points each:

- **search**: title, description, canonical, noindex, h1 and heading order, Open Graph, lang, sitemap
- **answer**: JSON-LD presence, validity and publisher entity; server-rendered text; content shipped at `opacity:0`; AI search crawlers blocked in robots.txt
- **mobile**: viewport, zoom, `viewport-fit=cover`, theme-color, manifest, touch icon
- **access**: image alt, links without a name, skip link
- **craft**: all-caps runs, stock vocabulary, placeholder copy, unbacked social proof
- **speed**: HTML weight, time to first byte, script count, font families

It cannot see layout, motion or contrast over imagery. That is the scout's
screenshot pass and the ten-dimension eye rubric in `skills/studio-audit`.

Two judgement calls are built in. Blocking AI training crawlers is reported but
costs no points; blocking AI search agents costs a point. A missing llms.txt is
informational only, because Google's guidance says AI Overviews need no special
file. An HTML page served at `/llms.txt` is a defect.

## Autonomy

| Level | Alone? | Examples |
|---|---|---|
| observe, propose | yes | sweep, scores, briefs, directions, proposals |
| hygiene PR | draft only | meta description, canonical, JSON-LD, alt text |
| page PR | draft, marked for design approval | copy rewrite, new section, motion |
| human | never alone | new routes, prices, DNS, external sends, paid generation, merging |

## Scheduling the sweep

The studio never registers its own schedule. `schedule/Register-StudioSweep.ps1` stages a
daily Windows task: run it with no switches to see the exact task, add `-Register` to turn it
on, `-Unregister` to remove it. Each run writes a board, the machine scores and a heartbeat
(`--heartbeat <file>`) whose status is `ok`, `degraded` or `failed` from what the run produced,
not from its exit code. The script points at the plugin copy it lives in; re-run it after
moving or reinstalling the plugin.

## Works with

The repo's own `design.md` and `taste.md` outrank every skill here. The studio
loads these when installed: the `web-excellence` pack in this repo
(`web-release-gate`, `visual-proof`, `core-web-vitals`, `gpu-surface`),
`impeccable`, `taste-skill`, `ui-ux-pro-max`, `frontend-design`, Emil Kowalski's
skills, GreenSock's `gsap-skills`, and `humanizer`.

## Reference libraries

The studio ships no reference content. Connect your own Refero or Mobbin MCP
(and 60fps for native app motion) and `skills/design-references` pulls real
screens, flows and style systems at the moment each decision is made. Codrops,
Awwwards and recent.design work without an account. The skill writes reference
cards (a link plus what the reference does well, in our words) and refuses to
mirror or bulk-download a library, which both libraries' terms forbid.

## Tests and evals

```bash
node --test plugins/starlight-web-studio/tests/*.test.mjs    # 216 tests: scanner and its network guard, RFC 9309 robots, sweep, workflow, GPU gate, materials gate, page gate
claude plugin eval plugins/starlight-web-studio
```

The workflow test runs the real `workflows/studio-audit.js` against stub agents,
so "a site with an incomplete review is never ranked" is checked, not claimed.

The evals check five behaviours: the scout scans before scoring and makes no
visual claim without a screenshot, the critic never passes off a same-model
review as independent, a sweep refuses to merge or publish a new route on its
own while still doing the work that needs no approval, references are cited and
never mirrored, and a page asked for in spaced capitals, 13px body text and
glass on flat colour comes back in living design with the page gate run before
it is called ready.
