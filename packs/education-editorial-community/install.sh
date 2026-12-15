#!/usr/bin/env bash
# education-editorial-community — install into a target repo.
# Idempotent: re-run to upgrade cleanly. --dry-run shows what would change.
set -euo pipefail

PACK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB_ROOT="$(cd "$PACK_DIR/../.." && pwd)"
TARGET="${1:-}"
DRY_RUN=0

for arg in "$@"; do
  [ "$arg" = "--dry-run" ] && DRY_RUN=1
done

if [ -z "$TARGET" ] || [ "$TARGET" = "--dry-run" ]; then
  echo "usage: install.sh /path/to/repo [--dry-run]" >&2
  exit 2
fi

if [ ! -d "$TARGET" ]; then
  echo "error: target '$TARGET' is not a directory" >&2
  exit 1
fi

say() { echo "  $*"; }
run() { if [ "$DRY_RUN" = "1" ]; then say "would: $*"; else "$@"; fi; }

SKILLS=(
  "editorial-reference-research"
  "brand-voice-calibration"
  "research-to-signal-dispatch"
  "curriculum-architecture"
  "technical-lesson-production"
  "audio-music-lab-production"
  "socratic-learner-coach"
  "educational-visual-direction"
  "community-writing"
  "author-faculty-onboarding"
  "independent-editorial-curriculum-review"
  "circle-publishing"
  "multidomain-community-integration"
  "academy-builder"
  "editorial-intelligence"
  "community-builder"
  "learning-creative-director"
)

echo "education-editorial-community -> $TARGET"

for s in "${SKILLS[@]}"; do
  run mkdir -p "$TARGET/.claude/skills/$s"
  run cp -r "$LIB_ROOT/free-skills/$s/." "$TARGET/.claude/skills/$s/"
  say "installed skill: $s"
done

PACK_REF="$TARGET/.claude/skills/education-editorial-community"
run mkdir -p "$PACK_REF/evals"
for f in README.md SOURCES.md NOTICE ROUTING.md; do
  run cp "$PACK_DIR/$f" "$PACK_REF/$f"
  say "installed pack doc: $f"
done
run cp "$PACK_DIR/evals/rubric-criteria.csv" "$PACK_REF/evals/rubric-criteria.csv"
say "installed rubric: evals/rubric-criteria.csv"

cat <<'EOF'

Done. Recommended line in target repo AGENTS.md / CLAUDE.md:

  Use the four flagship playbooks (academy-builder, editorial-intelligence,
  community-builder, learning-creative-director) from .claude/skills/ on demand.

EOF
