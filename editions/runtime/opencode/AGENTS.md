# Coordination contract

OpenCode runs the fleet, so the rules are about delegation and evidence.

## A delegation brief contains

1. The scope, in files or paths.
2. The done-condition, as a command or an observable artifact.
3. The validation owner: who runs the check, and that it is not the maker.
4. The write scope: one lane, one worktree, no shared tree.

A brief missing any of the four is not ready to send.

## Lanes

- Claim before writing. Record the branch and the paths.
- One writer per worktree. A second writer gets a worktree, never a merge conflict.
- Release the lane when you stop, including when you stop unfinished.

## Evidence

- A subagent summary is a claim. Read the artifact it produced before relying on it.
- Missing scope and out-of-scope extras are both defects.
- Amend the same child session instead of respawning it.

## Completion

Report the command, the exit code and the relevant output. Do not report elapsed time or token counts as progress.
