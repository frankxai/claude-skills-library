# Page gate

Your agent's web pages come out with the same tells: spaced capitals over every heading, 13px body
text, frosted glass on a flat background. Page gate finds them by reading the page the way a
browser would, and hands your agent the fix.

Installed as a plugin, it checks every HTML page right after your agent writes it. As a command, it
also reads live sites.

Node 22 or later. No dependencies, no model calls, no API key.

## Install

In Claude Code:

```text
/plugin marketplace add frankxai/claude-skills-library
/plugin install page-gate@claude-skills-library
```

Or run it with nothing installed:

```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library.git
cd claude-skills-library/packs/page-gate
node bin/page-gate.mjs https://example.com
node bin/page-gate.mjs dist/ --root dist
```

## What it catches

`examples/before.html` is a short release note in the usual style. This is the gate on that file:

```text
| Rule | Result | Findings |
|---|---|---|
| no-uppercase | FAIL | 1 |
| caps-text | ok | 0 |
| tracked-label | FAIL | 1 |
| label-above-heading | FAIL | 2 |
| body-text-16 | FAIL | 2 |
| glass-nothing-behind | FAIL | 1 |
| coverage | ok | 0 |
```

`examples/after.html` is the same page with the fixes in, and it passes. Open both.

| Rule | Fails when |
|---|---|
| `no-uppercase` | the CSS sets text in capitals or small caps |
| `caps-text` | the copy itself is typed in capitals |
| `tracked-label` | a label has positive letter-spacing |
| `label-above-heading` | a label or generated text sits directly above a heading |
| `body-text-16` | running text computes to under 16px at 360, 768 or 1440 wide |
| `glass-nothing-behind` | a `backdrop-filter` pane is opaque, or has only flat colour behind it |
| `coverage` | the gate could not read a stylesheet or resolve a value it had to judge |

The page is judged at rest and again with every hover, focus, checked and open state on, so a rule
that only applies on hover can neither hide a failure nor slip through.

`coverage` is why a pass means something. A linter that skips what it cannot parse reports the
broken page as clean; this one fails it and says what it could not read.

## The automatic check

The plugin adds one `PostToolUse` hook. After your agent writes or edits an `.html` file, the hook
gates that file and shows the agent the findings. It never blocks or changes a write, it stays
silent on a clean page, and if it crashes the edit goes through as normal. It does not see pages a
shell command writes.

These rules are opinions. Turn any of them off for a project in `.page-gate.json`, in the folder
you work from:

```json
{ "off": ["tracked-label"], "hook": true }
```

Set `"hook": false` to keep the command and drop the automatic check. `coverage` cannot be turned
off.

## Live sites

It sends plain requests for the page and its stylesheets and nothing else. A page cannot point it at
your own network: private and local addresses are refused, on redirects too, unless they are on the
site you named. `node bin/page-gate.mjs http://localhost:3000` works.

## In CI

The command exits 0 on pass, 1 on any error and 2 on a wrong call, and `--json` prints the findings
with file, line, viewport and fix.

```yaml
- run: node page-gate/bin/page-gate.mjs dist/ --root dist
```

## What it does not do

- It does not run scripts. Markup and styles they add are outside the check, and a page that is
  empty until a script runs fails `coverage`.
- It takes `@supports` conditions as met unless they open with `not`.
- It does not compute layout. "Behind" a pane means a painted ancestor, an earlier positioned
  layer, a shared grid cell, or a pinned pane.
- It cannot tell you the page looks good. A page can pass every rule and still be dull.
- It has no measured false-positive rate. It was tried on a handful of production sites and the
  findings were sampled by hand, which is a check and not a benchmark.

For a score of a whole site, or a review that uses the site as a visitor would, see the other packs
in this repo. Page gate answers one question about one page: do these patterns appear, yes or no.

## Tests

```bash
node --test packs/page-gate/tests/*.test.mjs
```

The suite covers the CSS tokenizer, the HTML tree, selector matching, the cascade and each rule,
and reads a real site served on localhost for the live path. `false-pass.test.mjs` holds the pages
that once passed and should not have.

## Paid packs

Join the [Starlight waitlist](https://www.frankx.ai/waitlist?intent=claude-skills-library&utm_source=github&utm_medium=readme&utm_campaign=page-gate)
for paid packs of skills that ship with recorded behavioural evals.
