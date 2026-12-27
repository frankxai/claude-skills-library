# TokenEconomizer adoption plan

Decision, 2026-12-22: **adopt with changes**. Claude Code only, at one reviewed commit, as an optional add-on that `scripts/economizer.mjs` installs. Neutron does not vendor it or turn it on by itself.

[microsoft/TokenEconomizer](https://github.com/microsoft/TokenEconomizer) (MIT, [arXiv 2610.22732](https://arxiv.org/abs/2610.22732)), reviewed at `7cdeb264383e9600445b1d86a6d5a4304a540ead`.

## What it does here

RTK shrinks command output. This add-on tackles a different cost: a session retrying a command that earlier sessions already found does not work in this repository. It learns such facts from Claude Code's own session logs and adds them when a new session starts.

Expect a small effect. The cap is 4 facts and 150 tokens per repository. The authors' 18.4–30.9% lower cost was measured on SWE-Bench with mechanisms that are off here, so it does not carry over. This pack has no saving to report yet.

## What the installer changes from upstream

| Upstream | Here | Why |
|---|---|---|
| Six hooks, one of them on every tool call | `SessionStart` only | With the loop guard off, the per-call hook does no useful work. It took a median of 158 ms per call on Linux. |
| Learns in a process detached at `SessionEnd` | Learns in an async `SessionStart` hook, from earlier sessions | Claude Code gives a plugin's `SessionEnd` hook 1.5 seconds, and a longer `timeout` in the plugin [does not raise that](https://code.claude.com/docs/en/hooks). On one Windows 11 machine short of memory the hook took 10.5 to 11.5 seconds. |
| Starts through a shell script | Starts Python directly by its full path | No shell and no `PATH` lookup. The Microsoft Store Python is refused. |
| Settings in a file | The same file, and again in the hook command | Upstream ignores a damaged settings file without a warning and returns to its defaults. The hook's copy wins. |

The settings and the reason for each are in the [README](README.md#repository-memory-tokeneconomizer).

A session counts as finished once its log has been still for an hour. A fact needs three sessions that confirm it, so expect the first one after four or more sessions in a repository.

## Roll out

1. **Install** in two or three repositories where sessions often hit failing commands:

   ```
   node scripts/economizer.mjs install --repo <dir>            # dry run
   node scripts/economizer.mjs install --repo <dir> --apply
   node scripts/economizer.mjs status                          # source, settings, three timed hook runs
   ```

   Go on only if `status` exits 0 and every timed run is well under the 15 second limit.
2. **Work normally**, starting sessions inside those repositories. Facts are added only for the folder a session starts in.
3. **Read every fact** with `/tokeneconomizer:microskills` before trusting it. RTK can cause a false one: if `rtk` itself is missing, the plugin can learn that `pytest` is.
4. **Measure**: the same task, commit, model and effort in paired fresh sessions, with the plugin absent in one arm. Learn the facts first, then compare billed tokens with `neutron.mjs ledger compare`. Use at least 20 pairs. Do not use TokenEconomizer's own ledger as the result: an [open issue](https://github.com/microsoft/TokenEconomizer/issues/449) reports that it over-counts forked sessions.

## Exit criteria

- **Widen** with `--everywhere`: at least 5% lower weighted cost over 20 or more pairs, an interval that excludes zero, no drop in pass rate, no false fact.
- **Remove**: an unexplained model call, outbound send or settings write, a false fact that causes a failure, or no saving after 20 pairs.

```
node scripts/economizer.mjs uninstall --repo <dir> --apply
```

Learned data stays in `~/.tokeneconomizer`. To pause without uninstalling, set `TE_DISABLE=1`.

## Not in scope

- **Codex.** Not installed from this pack. Upstream lists Codex on Windows as untested.
- **Grok.** It also loads plugins from `~/.claude/plugins`; the hook exits at once when Grok starts it.
- **Loop guard.** Off until [issue 437](https://github.com/microsoft/TokenEconomizer/issues/437) is fixed and the fix is reviewed.
- **A newer commit.** Review the difference first, then change `PIN` in `scripts/economizer.mjs`.

## Evidence

| Check | Result |
|---|---|
| Upstream offline tests at the pin, Linux, Python 3.13 | 2,314 passed, 41 skipped (the skips include the native Windows paths) |
| This installer, then six real `claude -p` sessions against a stub API, Linux, Claude Code 2.1.355 | One fact learned, and added from the fifth session on |
| Model requests in those sessions, with a damaged settings file in place | 12, the same two per session as the main model makes; none from the plugin |
| Child processes and network connections opened by the two hooks (traced on a run with nothing to learn) | None |
| Start hook, Linux | 100 to 113 ms |

**Not verified:** this version of the hooks on Windows, a session in the desktop app, the real RTK binary beside it, and any saving. In `claude -p`, Claude Code stops background hooks when the run ends, so learning can be cut short there; the next session tries again.
