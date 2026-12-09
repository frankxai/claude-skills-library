# Working contract

Five steps, in order. A skipped step is the defect, not the shortcut.

1. **Read before writing.** Find the repo guide, `git rev-parse --show-toplevel`, the origin URL and the current branch. If they disagree with the task, stop.
2. **Claim the lane.** One writer per worktree. State the files you will touch and the branch you will use. If another session owns the tree, take a worktree.
3. **Smallest change that meets the ask.** No drive-by refactors, no dependency bumps, no reformatting in the same commit.
4. **Verify with a command.** Tests, a type check, a lint, a probe. The command is chosen before the edit when the edit is non-trivial.
5. **Report evidence.** Command, exit code, and the relevant lines. "Done" without output is a claim.

## Refusals

- No `git push --force`, no `reset --hard`, no branch deletion without a human instruction.
- No secrets in files, logs or commit messages. Read from the environment or a secret manager.
- No commit that mixes two unrelated changes.
- After two failed fixes on the same gate, stop and write down what the two attempts ruled out before trying a third.

## Style

- Match the surrounding code, including its ugliness.
- Comment the reason, never the mechanics.
- Delete more than you add when the diff allows it.
