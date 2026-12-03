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

Generated from `results/2026-10-06/aggregate-result.json` by `scripts/summarize.mjs`. Scores are the share of outcome runs the judge passed; four runs per arm, which is a probe and not a benchmark.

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

Three limits apply to every number above. The sample is four runs per arm. The model under test and the judge are both Anthropic models, so the judging is not independent. The cases were written by an agent that had read the skills first.

## Run the cases yourself

You need Claude Code 2.1.290 or later, signed in. A full run of all thirty cases cost 13.22 USD on 2026-10-06, so set a ceiling.

```bash
cd packs/skills-with-evals
claude plugin eval . --ablation with-without --judge-model haiku --max-cost-usd 6 \
  --no-publish --trust-plugin --threshold 0 -j 3 \
  --output-dir results/<date> --report results/<date>/report.html
node scripts/summarize.mjs results/<date>
```

`summarize.mjs` writes `table.md` beside the raw result, so the table in a write-up is never typed by hand.

## Use the cases on your own skill

Each skill has a folder under `evals/` with three `case.yaml` files. To test a skill of your own:

1. Copy one skill's folder, for example `evals/ai-architect-review/`, and rename it after your skill.
2. In the two outcome cases, write a prompt that carries everything the model needs. The sandbox directory is empty, so a prompt that says "our auth middleware" gets a question back instead of an answer. That mistake invalidated two skills in the first run.
3. Set the `skill-fired` grader's `input_match` to your skill's name, and write the `llm` grader's criteria as a list of things a correct answer must contain.
4. In the no-trigger case, write a prompt that is near your skill's topic but should not load it.
5. Run with `--ablation with-without`. A skill that scores the same as the baseline has taught the model nothing on that case.

## What happens next

The rewritten cases and the three skills that never ran need a second run, and the judge needs to come from a different provider than the model under test. Both cost model spend, so they wait for the maintainer's approval. Until a skill here passes on a rerun, nothing in this pack is called proven.

If you would use skills that arrive with a passing record, [say which one should be first](https://github.com/frankxai/claude-skills-library/discussions/130).

## Licence

MIT, same as the library.
