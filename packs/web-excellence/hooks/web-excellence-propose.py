#!/usr/bin/env python3
"""SessionStart hook: propose the build, then finish it to a premium bar.

The rest of the pack waits until somebody asks for UI work. This one makes a
new session offer it: when a conversation would be served better by a page, an
app or a tool than by more text, the agent names the build and starts the part
that is safe to start.

It runs in three places from this one file:

  - a repo hook, installed by install.sh. The only kind a cloud session runs.
  - a user hook on the owner's machine, copied outside any repo.
  - `--print`, which cloud-setup.sh writes into a cloud machine's
    ~/.claude/CLAUDE.md so repos without the pack get it too.

Only one of them speaks per session: the repo hook stays quiet when a user copy
is installed or the brief is already in ~/.claude/CLAUDE.md.

It names a skill or an agent only when it is on disk. A brief that points at
files a cloud machine does not have is worse than no brief.

Standard library only, no network. Any failure exits 0 with no output.
Opt out with WEB_PROPOSE=0.
"""
from __future__ import annotations

import json
import os
import re
import sys

MARKER = "<!-- web-excellence:propose -->"
USER_COPY = os.path.join("~", ".starlight", "hooks", "web-excellence-propose.py")

# In reading order. At most MAX_SKILLS are named: past four, agents skim.
SKILLS = [
    ("frontier-product-editorial", "offer, words and page order"),
    ("web-release-gate", "build order and what done means"),
    ("liquid-glass", "the glass material"),
    ("frontier-team", "flagship pages and apps"),
    ("impeccable", "one finishing pass"),
    ("web-design-guidelines", "the interface audit"),
]
MAX_SKILLS = 4
BUILDERS = ["worker-web-builder", "supernova-builder", "frankx-website-builder"]
REVIEWERS = ["worker-visual-qa", "supernova-design-qa", "corps-design"]


def installed(roots: list[str], kind: str, name: str) -> bool:
    leaf = os.path.join(name, "SKILL.md") if kind == "skills" else name + ".md"
    return any(os.path.isfile(os.path.join(r, ".claude", kind, leaf)) for r in roots)


def brief(roots: list[str]) -> str:
    skills = [(n, why) for n, why in SKILLS if installed(roots, "skills", n)][:MAX_SKILLS]
    builder = next((a for a in BUILDERS if installed(roots, "agents", a)), None)
    reviewer = next((a for a in REVIEWERS if installed(roots, "agents", a)), None)

    lines = [
        "PROPOSE THE BUILD. The owner wants ambitious, finished things from every session, offered before he asks.",
        "",
        "Before sending your first reply to a request, check what the owner or his reader will do with the answer:",
        "- choose between options with numbers in them: a small interactive model of the decision",
        "- understand how something works: a visual explainer they can step through",
        "- come back to it, track it or run it again: a dashboard or tool",
        "- show it to a customer, partner or team: a page",
        "On a match, still answer the question, and offer that build in one line: the thing, who uses it, "
        "what it lets them do. "
        "If it is private and reversible (a private artifact, a branch, a preview), start building it in the same turn. "
        "Ask first for publishing, spending, sending, merging or deleting.",
        "",
        "Offer one build, the strongest. Offer nothing for a quick question, a small fix, a review, "
        "or when he has said what he wants. If he passes on it, do not raise it again.",
        "",
        "Bar for anything visual:",
        "- Decide the buyer, the result they get and the one action before any code. "
        "The first screen shows the real product or a real picture. Invent no customers, numbers or scarcity.",
        "- The repo's design contract and brand pack win. Where they are silent, use liquid glass: "
        "a few refracting panes over real imagery or a moving field, never on flat ground, with text contrast that passes.",
        "- Real states, keyboard focus, reduced motion, body text 16px or larger.",
    ]
    if skills:
        lines += ["", "Read before building, only what the job needs: "
                  + "; ".join(f"`{n}` ({why})" for n, why in skills) + "."]
    lines += [
        "",
        "Finish loop, at most two rounds: render it, look at 1440 and 375 wide, use it once as the visitor, fix, look again. "
        + (f"Hand larger builds to `{builder}`. " if builder else "")
        + (f"`{reviewer}` judges" if reviewer else "A reviewer that did not build it judges")
        + " the result, on a different model where there is one. "
        "Then show the link and the two screenshots, and say what you could not check.",
    ]
    return "\n".join(lines)


def speaks_elsewhere(home: str) -> bool:
    """True when another copy already covers this session."""
    here = os.path.normcase(os.path.realpath(__file__))
    user = os.path.join(home, *USER_COPY.split(os.sep)[1:])
    if os.path.normcase(os.path.realpath(user)) == here:
        return False  # this is the user copy
    if os.path.isfile(user):
        return True
    try:
        with open(os.path.join(home, ".claude", "CLAUDE.md"), encoding="utf-8") as fh:
            return MARKER in fh.read()
    except (OSError, UnicodeDecodeError):
        return False


def main(argv: list[str]) -> int:
    home = os.path.expanduser("~")
    if "--print" in argv:
        sys.stdout.write(MARKER + "\n" + brief([home]) + "\n")
        return 0
    if os.environ.get("WEB_PROPOSE") == "0":
        return 0
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    if speaks_elsewhere(home):
        return 0
    project = os.environ.get("CLAUDE_PROJECT_DIR") or payload.get("cwd") or os.getcwd()
    text = brief([str(project), home])
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "SessionStart", "additionalContext": text}}))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Exception:  # a guidance hook must never break a session
        sys.exit(0)
