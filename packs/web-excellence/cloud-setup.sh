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

# The file may hold the owner's own instructions, so nothing is replaced unless
# every read and write worked and our block is exactly one well-formed pair.
BRIEF="$BRIEF" "$PY" - "$HOME_CLAUDE/CLAUDE.md" <<'PYEOF' || echo "web-excellence: brief not written, CLAUDE.md left as it was"
import os, shutil, sys, tempfile

path = sys.argv[1]
BEGIN, END = b"<!-- web-excellence:cloud:begin -->", b"<!-- web-excellence:cloud:end -->"
if os.path.islink(path) or (os.path.exists(path) and not os.path.isfile(path)):
    sys.exit("web-excellence: CLAUDE.md is a link or not a regular file")
old = b""
if os.path.exists(path):
    with open(path, "rb") as fh:
        old = fh.read()
lines = old.splitlines(keepends=True)
marks = [(i, m) for i, line in enumerate(lines) for m in (BEGIN, END) if m in line]
if marks:
    whole = [m for _, m in marks] == [BEGIN, END] and all(lines[i].strip() == m for i, m in marks)
    if not whole:
        sys.exit("web-excellence: the managed block in CLAUDE.md is damaged")
    del lines[marks[0][0]:marks[1][0] + 1]
keep = b"".join(lines)
if keep and not keep.endswith(b"\n"):
    keep += b"\n"
note = b"\n\nSkills are in ~/.claude/skills/<name>/SKILL.md. If one is not listed as a skill, read the file.\n"
brief = os.environ["BRIEF"].replace("\r", "").encode("utf-8", "surrogateescape")
new = keep + BEGIN + b"\n" + brief + note + END + b"\n"
if new == old:
    sys.exit(0)
fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix=".CLAUDE.md.")
try:
    with os.fdopen(fd, "wb") as fh:
        fh.write(new)
        fh.flush()
        os.fsync(fh.fileno())
    if os.path.exists(path):
        shutil.copymode(path, tmp)
        if hasattr(os, "chown"):
            st = os.stat(path)
            os.chown(tmp, st.st_uid, st.st_gid)
    else:
        os.chmod(tmp, 0o644)
    os.replace(tmp, path)
except BaseException:
    os.unlink(tmp)
    raise
print("web-excellence: brief ready in " + path)
PYEOF
exit 0
