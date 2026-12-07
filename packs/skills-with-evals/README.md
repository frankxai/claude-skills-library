# Skills with evals

Ten agent-architecture skills from this library. Each one ships with three eval cases (two that should trigger it and are graded on the answer, one that should not trigger it), a baseline arm that runs the same prompts with no plugin loaded, and the recorded output of the first run.

The record is the point. On 2026-10-06 seven of the ten skills reached a verdict before the run hit its cost ceiling, and none passed the verdict rule. Read [RESULTS.md](RESULTS.md) before you trust any skill here, including these.

## Install

```text
/plugin marketplace add frankxai/claude-skills-library
/plugin install skills-with-evals@claude-skills-library
```

That loads the ten skills. The eval cases, the raw results and the summary script come with the plugin directory, so you can rerun them or point them at your own skill.

## What the first run showed

Generated from `results/2026-10-06/aggregate-result.json` by `scripts/summarize.mjs`. Each number is the mean of the per-run scores on the outcome cases, where a run's score is the fraction of its graders that passed. It is not the share of runs that passed outright: langgraph-patterns shows a 0.08 baseline because one baseline run scored a third and the rest scored zero. Each arm has four outcome runs, except the mcp-architecture baseline, which has three because the cost ceiling skipped one judge. That is a probe, not a benchmark.

| Skill | Verdict | Baseline | With skill | Delta | What it means |
|---|---|---|---|---|---|
| langgraph-patterns | FAIL by rule | 0.08 | 0.50 | +0.42 | Largest lift. Two runs timed out at 300 s. |
| ai-architect-review | FAIL by rule | 0.50 | 0.75 | +0.25 | Produced its decision format where the baseline did not. One timeout per arm. |
| mcp-architecture | FAIL | 1.00 | 1.00 | 0.00 | The model already knew the material on these cases. |
| agentic-orchestration | FAIL | 1.00 | 0.75 | -0.25 | No lift on these cases. |
| hooks-automation | FAIL | 0.38 | 0.25 | -0.13 | Never fired in four runs. The description and the body disagree. |
| feynman-thinking | Invalid cases | 0.00 | 0.00 | 0.00 | The prompts assumed a repo the sandbox did not have. Cases rewritten 2026-11-03, not rerun. |
| loop-designer | Invalid cases | 0.00 | 0.00 | 0.00 | Same fault, same fix, not rerun. |
| model-routing | Not run | n/a | n/a | n/a | The run stopped at its cost ceiling. |
| todo-discipline | Not run | n/a | n/a | n/a | Never started. |
| verification-quality | Not run | n/a | n/a | n/a | Never started. |

The verdict rule fails a skill when its with-skill score is under 0.8, its delta is zero or negative, or it fires on more than 20 percent of the prompts it should ignore. No skill fired on a prompt it should have ignored.

Three limits apply to every number above. The sample is at most four runs per arm. The model under test and the judge are both Anthropic models, so the judging is not independent. The cases were written by an agent that had read the skills first.

## Run the cases yourself

You need Claude Code 2.1.290 or later, signed in. The 2026-10-06 run spent 13.22 USD and was stopped by its cost ceiling with 22 of 30 cases finished, so the cost of a complete run has not been measured. Set a ceiling.

```bash
cd packs/skills-with-evals
claude plugin eval . --ablation with-without --judge-model haiku --max-cost-usd 6 \
  --no-publish --trust-plugin --threshold 0 -j 3 \
  --output-dir results/<date> --report results/<date>/report.html
node scripts/summarize.mjs results/<date> > results/<date>/table.md
```

`summarize.mjs` prints the table to standard output and writes no file, so redirect it as shown. A table in a write-up should be that file, never typed by hand.

## Use the cases on your own skill

Each skill has a folder under `evals/` with three `case.yaml` files. To test a skill of your own:

1. Copy one skill's folder, for example `evals/ai-architect-review/`, and rename it after your skill. Renaming the folder changes nothing inside the files, so the next four steps are all required.
2. In all three `case.yaml` files, change `name`, `description` and `tags` to your skill's name. The summary script groups runs by the part of `name` before the double hyphen, so a stale name files your results under the old skill.
3. Point both matchers at your skill: `input_match` on the `skill-fired` grader in the two outcome cases, and `input_match` on the `skill-not-fired` grader in the no-trigger case. If the no-trigger matcher still names the old skill, that case passes even when your skill fires where it should not.
4. Replace every skill-specific grader. The copied outcome case carries a `regex` grader for `MADE|DEFERRED|UNMADE|ABSENT`, which is that skill's own output format; delete it or write your own. Write the `llm` grader's criteria as a list of things a correct answer must contain.
5. Write the prompts. Each outcome prompt must carry everything the model needs: the sandbox directory is empty, so a prompt that says "our auth middleware" gets a question back instead of an answer. That mistake invalidated two skills in the first run. The no-trigger prompt should sit near your skill's topic without calling for it.

Then run with `--ablation with-without`. A skill that scores the same as the baseline has taught the model nothing on that case.

## What happens next

The rewritten cases and the three skills that never ran need a second run, and the judge needs to come from a different provider than the model under test. Both cost model spend, so they wait for the maintainer's approval. Until a skill here passes on a rerun, nothing in this pack is called proven.

If you would use skills that arrive with a passing record, [say which one should be first](https://github.com/frankxai/claude-skills-library/discussions/130).

## Licence

MIT, same as the library.
