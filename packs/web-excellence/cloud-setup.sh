#!/usr/bin/env bash
# cloud-setup.sh: give every session in a Claude Code cloud environment the
# web-excellence skills, the web workers and the propose-the-build brief,
# whichever repo it opens.
#
# A cloud machine never sees ~/.claude from your own computer, and a repo hook
# only helps in repos that carry the pack. The environment's setup script runs
# before Claude Code starts and is documented to be able to write
# ~/.claude/CLAUDE.md, so that is where the brief goes.
#
# In the environment's settings on claude.ai/code, "Setup script":
#
#   git clone --depth 1 https://github.com/frankxai/claude-skills-library /tmp/csl \
#     && bash /tmp/csl/packs/web-excellence/cloud-setup.sh || true
#
# A setup script that exits non-zero stops the session from starting, so this
# always exits 0. It adds and never overwrites: a skill or agent that is already
# there stays, and the brief goes into its own fenced block. Safe to run twice.
set -u

PACK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 0
HOME_CLAUDE="${HOME:-/root}/.claude"
BEGIN='<!-- web-excellence:cloud:begin -->'
END='<!-- web-excellence:cloud:end -->'

mkdir -p "$HOME_CLAUDE/skills" "$HOME_CLAUDE/agents" || exit 0

for src in "$PACK_DIR"/skills/*/; do
  name="$(basename "$src")"
  [ -e "$HOME_CLAUDE/skills/$name" ] || cp -R "$src" "$HOME_CLAUDE/skills/$name" || true
done
for src in "$PACK_DIR"/agents/*.md; do
  name="$(basename "$src")"
  [ -e "$HOME_CLAUDE/agents/$name" ] || cp "$src" "$HOME_CLAUDE/agents/$name" || true
done

PY="$(command -v python3 || command -v python || true)"
[ -n "$PY" ] || { echo "web-excellence: no python, brief not written"; exit 0; }
BRIEF="$("$PY" "$PACK_DIR/hooks/web-excellence-propose.py" --print)" || exit 0
[ -n "$BRIEF" ] || exit 0

FILE="$HOME_CLAUDE/CLAUDE.md"
TMP="$(mktemp)" || exit 0
# Drop our own earlier block, only when it is whole, and keep everything else.
if [ -f "$FILE" ]; then
  if grep -qxF "$BEGIN" "$FILE" && grep -qxF "$END" "$FILE"; then
    awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$FILE" >"$TMP" || exit 0
  elif grep -qxF "$BEGIN" "$FILE"; then
    echo "web-excellence: $FILE has a broken block, left alone"; rm -f "$TMP"; exit 0
  else
    cat "$FILE" >"$TMP" || exit 0
  fi
fi
{
  cat "$TMP"
  printf '%s\n%s\n\nSkills are in ~/.claude/skills/<name>/SKILL.md. If one is not listed as a skill, read the file.\n%s\n' \
    "$BEGIN" "$BRIEF" "$END"
} >"$TMP.new" && mv "$TMP.new" "$FILE"
rm -f "$TMP"
echo "web-excellence: skills, agents and brief ready in $HOME_CLAUDE"
exit 0
