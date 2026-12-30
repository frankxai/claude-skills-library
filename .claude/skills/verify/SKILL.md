---
name: verify
description: Proves a change in claude-skills-library works by running its real checks, reading the actual output and measuring the targets. Use before saying a change is done, before marking a PR ready, and whenever someone asks "did you check it".
metadata:
  owner: maintainer
  status: active
---

# Verify claude-skills-library

Reading the diff is not evidence. Run the commands below and report what they printed.

## 1. Setup and static checks (always)

```
python3 scripts/validate_skills.py
python3 scripts/check_links.py
python3 scripts/check_counts.py
python3 scripts/generate_catalog.py --check
python3 scripts/generate_site.py --check
node scripts/build-catalog.mjs --check
```

No install step: Python 3 and Node only. On Windows use `python` when `python3` is not on the path. When a `--check` fails, run the generator without `--check` and commit its output.

## 2. Tests for the touched area

Run the narrowest suite that covers the change first, then the default suite when the change crosses an area.

```
node --test scripts/tests/<file>.test.mjs
node --test
```

## 3. See it running

There is no server. After a skill change, read its row in `docs/CATALOG.md`. After a site change, open `docs/index.html` in a browser at a phone and a desktop width. After a pack change, run that pack's own tests.

## 4. Measure the targets

Run each command in the Targets table of `docs/standards/PRODUCT.md` and paste the number next to its target. A missed target is a failed verification, even when every test is green.

## 5. Report

One block, in this order: what changed, the commands run with their results, the targets measured, and what was not checked. Name anything not run as not run.

## When verification fails

Fix the cause and run the failing step again. After two failed fixes for the same step, stop and report what is known. Add one line to `CLAUDE.md` for each piece of context that would have prevented the miss.
