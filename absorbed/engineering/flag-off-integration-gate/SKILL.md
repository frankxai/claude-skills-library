---
name: flag-off-integration-gate
description: "Prove that a new SDK, provider or service integration changes nothing while its flag is off, then prove it works with the flag on. Use when adding memory, analytics, payments, AI or another vendor to an existing repo, or when reviewing a pull request that claims to be additive."
license: Apache-2.0
---

# Flag-off integration gate

"Additive" is a claim about the code path where the integration is disabled. Test that path first, because it is the one that reaches production before anyone turns the feature on.

## Before the passes

- The tree is clean, the branch is the integration branch, and one named flag controls the feature.
- Record which tests already fail on the default branch. Those are reported as `pre_existing_unrelated`. They neither count against the change nor disappear from the report.
- Search for clients built at module scope. A vendor client created at import can validate a key or open a connection before any flag is read. Build it on first use.

## Pass A: flag unset, vendor key absent

Run the whole suite that existed before the change. It must match the default branch.

A failure here is a **hard fail**. An automated repair loop may not patch it, because the quickest patch is to edit the old test, and that deletes the evidence. Return it to the author.

## Pass B: flag set

1. Run the full suite with the new tests.
2. Make one real round trip through the vendor with a random disposable ID carrying a recognisable prefix. If the write is asynchronous, poll with a limit instead of sleeping once.
3. Start the app, trigger the write path, then read back in a new session. Assert on what the user sees, not on the SDK's return value.
4. Delete the disposable data, even after a failure. Sweep older leftovers by the same prefix, and never by a broader filter.

Use a test key. A vendor call that costs money or touches live customer data needs the owner's approval first.

## Report

```
pass_a: pass | fail          non_invasive: true | false
pass_b: pass | fail | not_run
pre_existing_unrelated: [...]
cleanup: done | left <ids>
not_checked: [...]
```

`not_checked` is never empty. These passes catch compile and runtime faults. They do not show that the right data is stored, that it is retrieved at the right moment, or that one user cannot read another's. Name those for the reviewer.

If a prerequisite is missing, exit with a different code from a test failure, so CI does not mistake "could not run" for "broken" or for "fine".

## Provenance

Re-expressed from `mem0ai/mem0`, `skills/mem0-test-integration/SKILL.md`, at `01e71093f862b7a76d83384433f7be3a955da06e` (Apache-2.0). Upstream tests its own SDK; this version is vendor-neutral. The two passes, the repair-loop ban, the module-scope check and disposable IDs are upstream's. Removing the vendor key in Pass A, the spend approval and the mandatory `not_checked` list are ours.

Built on SIP.
