# Model routing

Pick by shape, not by habit. Model IDs and prices change; read the current list before naming one.

| Shape | Use | Why |
|---|---|---|
| Large-context scouting, whole-repo reads, multimodal review | the long-context tier | one pass instead of ten chunked ones |
| Visual iteration and layout exploration | the fast visual tier | cheap enough to try three directions |
| Final implementation and refactors | the coding tier | fewer regressions per edit |
| Judgment calls that are hard to reverse | the strongest reasoning tier | the cost of being wrong exceeds the tokens |

## Rules

- Do not upgrade a task because the bigger model is available. Upgrade when the smaller one failed for a reason.
- Cap exploration: three directions, then choose.
- Record the model beside any number you report, so the number is reproducible.
