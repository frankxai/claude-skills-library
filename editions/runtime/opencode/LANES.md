# Lane discipline

## Claim

State four facts before the first write: the target path, the git root, the origin URL, the branch. If they do not match the task, the lane is wrong.

## One writer

Two sessions in one worktree is the failure mode this file exists to prevent. The second session takes a worktree:

```bash
git worktree add ../wt-<task> -b agent/<harness>/<task>-<date> origin/main
```

## Collision

If a file changed under you, stop. Do not rebase over it and do not re-apply your edit. Read the other change, decide whether your edit still applies, then land it as a separate commit.

## Release

Release on stop, including a stop with nothing finished. A lane held by a dead session blocks everyone behind it.

## Never

- `git add .` in a shared tree.
- Force-push a branch another lane is using.
- Commit generated files that a script can rebuild.
