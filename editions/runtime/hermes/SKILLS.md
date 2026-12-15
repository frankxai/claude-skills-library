# Skill safety gate

Run these six checks before installing a third-party skill. Any failure means do not install, whatever the README claims.

1. **License.** MIT, Apache-2.0, BSD, ISC, CC0 or Unlicense. No license file means no install. Public is not a license.
2. **Scripts read.** Every `scripts/` file read end to end. Network calls named and justified. No download-and-execute.
3. **Secret access.** A skill that reads `.env`, `~/.ssh`, browser profiles or a credentials file is refused. No exceptions for convenience.
4. **Shell surface.** Unbounded `rm -rf`, `curl | sh`, `chmod -R 777`, registry or system edits: refuse.
5. **Write scope.** The skill writes inside the workspace only. A skill that edits global config is a tool, not a skill.
6. **Provenance.** Upstream repo, commit and license recorded in `skill-upstreams` before the files land here.

## After install

- Run it once on a harmless input and read the transcript.
- If it asks for a secret, stop and treat it as failed.
- Re-check on upstream change; a pin that never moves is a silent fork.
