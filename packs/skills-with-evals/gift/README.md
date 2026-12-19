# The gift: one skill, its eval suite, its recorded failures

This is the free half of **Skills that ship with their evals** (`claude-skills-eval-pack`). Before
anyone is asked for a price, this is what they can have:

- [`ai-architect-review/SKILL.md`](ai-architect-review/SKILL.md) - the skill, byte for byte as the pack ships it
- [`ai-architect-review/evals/`](ai-architect-review/evals/) - its three eval cases: two outcome cases that should trigger it, one near-miss that must not
- [`ai-architect-review/SOURCE.md`](ai-architect-review/SOURCE.md) - where the skill came from
- [`ai-architect-review-run-result.md`](ai-architect-review-run-result.md) - the recorded run, every case, both arms, the failing cases named

## Why this skill

On the first run (2026-10-06) `ai-architect-review` showed the clearest probe signal in the pack:
**0.75 with the skill against 0.50 without** (+0.25), and the skill fired in every outcome run. It
still records **FAIL** under the pack's own rule, because 0.75 is below the 0.80 threshold and
outcome-a timed out once in each arm at 300 s. That is the point of the gift: the record includes the failures,
and nothing here is called proven.

## Revision

The 2026-10-06 run measured `ai-architect-review/SKILL.md` at sha256 `24d39ff5…`; the copy in this
gift is `146ad6fb…`. The difference is one frontmatter line: the upstream `source:` key moved under
`metadata:` so claude.ai accepts the upload (see `SOURCE.md`). The body is byte-identical, and no
part of the pack has been re-run since.

## Run it yourself

Requires Claude Code 2.1.290+ and a signed-in session.

```bash
cd packs/skills-with-evals
claude plugin eval . --ablation with-without --judge-model haiku --max-cost-usd 6 \
  --no-publish --trust-plugin --threshold 0 -j 3 \
  --output-dir results/<date> --report results/<date>/report.html
node scripts/summarize.mjs results/<date> > results/<date>/table.md
```

The recorded run cost 1.13 USD for this skill's twelve runs (13.22 USD across the ten-skill pack;
it stopped on its 13 USD ceiling before finishing).

To point these cases at your own skill, follow
[Use the cases on your own skill](../README.md#use-the-cases-on-your-own-skill).

## What this record does not show

- Two runs per case per arm (n=4 per arm across the two outcome cases). A delta of 0.25 on that
  sample is a probe, not a benchmark.
- The model under test is `claude-sonnet-5` and the judge is `haiku` - both Anthropic, so the
  judging is not independent.
- The cases were written by an agent that had read the skill.
- The run is from 2026-10-06. The skill text or the models may have changed since; the date on the
  record is the date it applies to.

Full limits and the rest of the pack: [`../RESULTS.md`](../RESULTS.md).
