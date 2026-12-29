---
name: logo-acceptance-tests
description: "Run pass or fail acceptance tests on a logo or brand mark before it is presented or shipped: small sizes, one colour, silhouette, unintended readings, originality and master file. Use when reviewing logo concepts, approving a final mark, or checking an existing mark for favicon, avatar or print use."
license: MIT
---

# Logo acceptance tests

A mark that looks good large on a white artboard has passed nothing yet. Run the same tests on each concept and again on the final file. Record pass, fail or not run for each; "looks fine" is not a result.

## Blocking tests

A failure here stops the presentation.

1. **16 px.** Render at favicon size. The core idea survives, or a simplified small version ships with it.
2. **One colour.** Black on white, then white on black. Reversed marks look heavier, so thin the reversed file if needed.
3. **Greyscale.** Adjacent segments still separate by value.
4. **Silhouette.** Blur it. The outline alone is still recognisable.
5. **Unintended readings.** View it at 90 and 180 degrees, mirrored, and tiny. Ask someone who has not read the brief what they see. Look for letters, body parts, and political, religious or hazard symbols.
6. **Letter identity.** Each customised letter is named correctly on the first try.
7. **Master file.** Vector only, text outlined, strokes expanded, clean `viewBox`, no embedded raster or filters.

## Craft tests

- Zoom into each junction for notches, slivers and hairline gaps.
- Correct optically: round forms overshoot, horizontals run slightly thinner, the centre is visual rather than arithmetic.
- Survive a circular avatar crop and a rounded app tile.
- For embroidery or engraving, confirm the minimum gap with the supplier before approval.
- Find the size where the mark stops being recognisable. The size just above it is the documented minimum.

## Originality

Place the mark among direct competitors and check that it stands apart. Run a reverse image search and search the relevant trademark registers. Report these as searches performed. They are not legal clearance, and only a qualified professional can give that.

## Context

Show it in five or six uses the business really has, plus the horizontal, stacked and symbol-only versions at their intended sizes. The idea must fit in one sentence.

## Report

List what failed, what changed with the amount ("counter opened from 6 to 10 units to hold at 16 px"), and what the owner still has to do, such as the trademark search or a print proof. A judgement that only the agent made is labelled as such: tests 4 to 6 need a person who has not seen the work.

## Provenance

Re-expressed from `kaankiziltug/logo-design-skill`, `skills/logo-design/references/testing-checklist.md`, at `9e92d677c1c4b971c13f492d62d81a3de7d27442` (MIT). We took the tests, not the bundled logo library or audit script. The split into blocking and craft tests, the three-state record and the outside-viewer rule are ours.

Built on SIP.
