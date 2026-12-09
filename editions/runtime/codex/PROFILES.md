# Profiles

Two profiles, because reading and editing deserve different permissions.

## review

Read-only. Use it for a second opinion on someone else's change, for a root-cause read, and for any adversarial check.

```toml
[profile.review]
approval_policy = "never"
sandbox_mode = "read-only"
```

Invoke: `codex --profile review`

Rules inside review:

- Restate the claim before judging it.
- Cite file and line for every finding.
- End with VERIFIED, NOT VERIFIED or INCONCLUSIVE. A review that ends in "looks good" is not a review.

## exec

Bounded writes. Use it for mechanical work: renames, migrations, generated files.

```toml
[profile.exec]
approval_policy = "on-request"
sandbox_mode = "workspace-write"
```

Invoke: `codex --profile exec`

Rules inside exec:

- One task per run, with the allowed paths stated up front.
- No network calls that were not part of the task.
- Stop on the first unexpected conflict and report it.

## Default

Interactive work uses the default profile. Do not grant `danger-full-access` to an unattended run.
