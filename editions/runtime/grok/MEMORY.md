# Memory policy

## Write

- Decisions with a date and the reason.
- Facts that will still be true in a month.
- Where a thing lives, when it moved and why.
- A correction that supersedes an earlier entry, with a pointer to it.

## Never write

- Secrets, tokens, keys, cookies, session IDs.
- Personal data about third parties.
- A number that a command can produce. Store the command instead.
- Speculation dressed as fact. Mark unknown as unknown.

## Format

One row per fact: `date | subject | claim | evidence`. Evidence is a path, a command or a URL. A claim with no evidence is stored as a question.

## Prune

On a schedule, not by feel: drop entries whose subject no longer exists, fold duplicates, and keep the newest correction. A memory store that only grows stops being read.
