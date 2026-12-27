---
name: page-gate
description: Checks a finished web page against six readable-design rules and fixes what fails - all caps, tracked-out labels, a kicker stacked on a heading, body text under 16px, and frosted glass with nothing behind it. Use when you have made or restyled a landing page, report, dashboard, artifact or HTML export, when someone asks why a page looks generic, dated or hard to read, when they ask for "liquid glass" or "sentence case", or before a page is published. Works on local files and on a live URL.
---

# Page gate

Run the gate on the page, fix what it reports at the source, run it again.

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/page-gate.mjs" <page.html | built folder | https://page> [--root <site root>]
```

It exits 0 on pass, 1 on any error and 2 when it was called wrongly or found nothing to read.

## The rules

| Rule | On the page | Fix |
|---|---|---|
| `no-uppercase`, `caps-text` | Sentence case: a capital on the first word and on names. Short acronyms are fine. | Take out the transform and retype the copy. |
| `tracked-label` | Letter-spacing on labels, tags and captions is zero or negative. | Remove it. Use weight or colour to set the label apart. |
| `label-above-heading` | Nothing sits directly above a heading: no eyebrow, tag, date line or `::before` text. | Put it in the heading, in the sentence under it, or cut it. |
| `body-text-16` | Paragraphs, list items and running text compute to 16px or more at 360, 768 and 1440 wide. Navigation, buttons and code may be smaller. | Raise the size at the rule the finding names. |
| `glass-nothing-behind` | A pane with `backdrop-filter` sits over a gradient, an image or another painted layer, and its own fill is translucent. | Paint the backdrop, thin the fill, or drop the blur. |
| `coverage` | The gate read every stylesheet and resolved every value it had to judge. | See below. This is a failure, never a pass. |

These are opinions about readable pages. When the person asked for one of these on purpose, keep
it, say so, and switch the rule off for the project in `.page-gate.json`:

```json
{ "off": ["no-uppercase"] }
```

Never switch a rule off to get a pass, and never rename a class or move a declaration somewhere
the gate does not look.

## Glass that works

Blur needs something to bend. Start from this and replace the colours with the brand's own:

```css
body {
  margin: 0;
  color: #e8ecff;
  font: 1.0625rem/1.6 system-ui, sans-serif;
  background: #070b18 radial-gradient(120% 80% at 20% 0%, #24306b 0%, transparent 60%) fixed;
}
.pane {
  background: rgb(255 255 255 / 0.08);
  border: 1px solid rgb(255 255 255 / 0.16);
  border-radius: 20px;
  -webkit-backdrop-filter: blur(24px) saturate(140%);
  backdrop-filter: blur(24px) saturate(140%);
}
@media (prefers-reduced-transparency: reduce) {
  .pane { background: rgb(16 22 44 / 0.94); -webkit-backdrop-filter: none; backdrop-filter: none; }
}
```

Over a photo or a generated picture, write every word as HTML on top of it. Text baked into an
image cannot be selected, translated or read aloud.

## Clearing a coverage error

- **A framework page** (Next.js, Astro, Vite): gate the running or deployed URL, or build it and
  gate the prerendered HTML with `--root` set to the output folder.
- **A local page with a CDN stylesheet:** save the stylesheet beside the page.
- **Styles written in the browser** (the Tailwind CDN script): build the CSS and link the file.
- **A selector or value the gate cannot resolve:** simplify the rule that sets the size, spacing
  or glass.

## What to report

Give the result line, any notes it printed, and whatever it could not check. A pass means these
patterns are absent from what the gate read. It does not run scripts and it cannot say whether
the page looks good, so look at the page too.
