#!/usr/bin/env python3
"""Tests for the propose-the-build hook and the cloud setup script.

    python3 packs/web-excellence/tests/test_propose.py
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

PACK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOOK = os.path.join(PACK, "hooks", "web-excellence-propose.py")
SETUP = os.path.join(PACK, "cloud-setup.sh")
BASH = "bash"
if sys.platform == "win32" and os.path.exists(r"C:\Program Files\Git\bin\bash.exe"):
    BASH = r"C:\Program Files\Git\bin\bash.exe"


def write(path: str, text: str = "x") -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def read(path: str) -> str:
    with open(path, encoding="utf-8") as fh:
        return fh.read()


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.home = os.path.join(self.tmp, "home")
        self.repo = os.path.join(self.tmp, "repo")
        os.makedirs(self.home)
        os.makedirs(self.repo)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def env(self, **extra):
        e = dict(os.environ, HOME=self.home, USERPROFILE=self.home, CLAUDE_PROJECT_DIR=self.repo)
        e.pop("WEB_PROPOSE", None)
        e.update(extra)
        return e

    def run_hook(self, *args, hook=HOOK, stdin=None, **extra):
        p = subprocess.run([sys.executable, hook, *args], capture_output=True, text=True, encoding="utf-8",
                           input=json.dumps({"cwd": self.repo}) if stdin is None else stdin, env=self.env(**extra))
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertEqual(p.stderr, "")
        return p.stdout

    def context(self, **kw):
        out = json.loads(self.run_hook(**kw))["hookSpecificOutput"]
        self.assertEqual(out["hookEventName"], "SessionStart")
        return out["additionalContext"]


class Hook(Base):
    def test_speaks_in_a_bare_repo_and_names_nothing_missing(self):
        text = self.context()
        self.assertIn("PROPOSE THE BUILD", text)
        self.assertNotIn("Read before building", text)
        self.assertNotIn("worker-", text)

    def test_names_only_installed_skills_and_agents(self):
        write(os.path.join(self.repo, ".claude/skills/liquid-glass/SKILL.md"))
        write(os.path.join(self.home, ".claude/skills/frontier-product-editorial/SKILL.md"))
        write(os.path.join(self.repo, ".claude/agents/worker-visual-qa.md"))
        text = self.context()
        self.assertIn("`liquid-glass`", text)
        self.assertIn("`frontier-product-editorial`", text)
        self.assertIn("`worker-visual-qa` judges", text)
        self.assertNotIn("web-release-gate", text)
        self.assertNotIn("worker-web-builder", text)

    def test_stays_short_with_everything_installed(self):
        for n in ("frontier-product-editorial", "web-release-gate", "liquid-glass", "frontier-team",
                  "impeccable", "web-design-guidelines"):
            write(os.path.join(self.repo, f".claude/skills/{n}/SKILL.md"))
        write(os.path.join(self.repo, ".claude/agents/worker-web-builder.md"))
        text = self.context()
        self.assertLess(len(text), 2600)
        self.assertNotIn("`impeccable`", text)  # four at most

    def test_keeps_the_gates_and_the_quiet_cases(self):
        text = self.context()
        self.assertIn("Ask first for publishing, spending, sending, merging or deleting", text)
        self.assertIn("Offer nothing for a quick question", text)
        self.assertIn("design contract and brand pack win", text)

    def test_repo_hook_is_quiet_when_the_user_copy_exists(self):
        write(os.path.join(self.home, ".starlight/hooks/web-excellence-propose.py"))
        self.assertEqual(self.run_hook(), "")

    def test_the_user_copy_itself_speaks(self):
        copy = os.path.join(self.home, ".starlight/hooks/web-excellence-propose.py")
        os.makedirs(os.path.dirname(copy))
        shutil.copy(HOOK, copy)
        self.assertIn("PROPOSE", self.context(hook=copy))
        write(os.path.join(self.home, ".claude/CLAUDE.md"), self.run_hook("--print"))
        self.assertEqual(self.run_hook(hook=copy), "")  # never twice in one session

    def test_quiet_when_the_brief_is_in_claude_md(self):
        write(os.path.join(self.home, ".claude/CLAUDE.md"), self.run_hook("--print"))
        self.assertEqual(self.run_hook(), "")
        with open(os.path.join(self.home, ".claude/CLAUDE.md"), "ab") as fh:
            fh.write(b"caf\xe9\n")  # Latin-1 text elsewhere in the file must not hide the marker
        self.assertEqual(self.run_hook(), "")

    def test_opt_out_and_bad_input(self):
        self.assertEqual(self.run_hook(WEB_PROPOSE="0"), "")
        for bad in ("", "not json", "[]"):
            self.assertIn("PROPOSE", self.run_hook(stdin=bad))

    def test_wired_once_in_the_settings_snippet(self):
        snippet = json.loads(read(os.path.join(PACK, "settings.snippet.json")))
        cmds = [h["command"] for e in snippet["hooks"]["SessionStart"] for h in e["hooks"]]
        self.assertEqual(sum("web-excellence-propose.py" in c for c in cmds), 1)
        self.assertEqual(sum("web-excellence-session.py" in c for c in cmds), 1)


class CloudSetup(Base):
    def setup_run(self, **extra):
        p = subprocess.run([BASH, SETUP], capture_output=True, text=True, encoding="utf-8", env=self.env(**extra))
        self.assertEqual(p.returncode, 0, p.stderr)
        return p.stdout

    @property
    def md(self):
        return os.path.join(self.home, ".claude", "CLAUDE.md")

    def test_installs_and_is_idempotent_and_keeps_existing_text(self):
        write(self.md, "# Mine\nkeep this\n")
        self.setup_run()
        first = read(self.md)
        self.assertIn("keep this", first)
        self.assertIn("PROPOSE THE BUILD", first)
        self.assertIn("`liquid-glass`", first)
        self.assertIn("`worker-web-builder`", first)
        self.assertTrue(os.path.isfile(os.path.join(self.home, ".claude/skills/liquid-glass/SKILL.md")))
        self.setup_run()
        self.assertEqual(read(self.md), first)

    def test_never_overwrites_a_skill_that_is_there(self):
        mine = os.path.join(self.home, ".claude/skills/liquid-glass/SKILL.md")
        write(mine, "my own")
        self.setup_run()
        self.assertEqual(read(mine), "my own")

    def test_a_damaged_block_is_never_touched(self):
        b, e = "<!-- web-excellence:cloud:begin -->\n", "<!-- web-excellence:cloud:end -->\n"
        for text in (f"a\n{b}half\nimportant tail\n", f"{b}x\n{e}mine\n{b}important tail\n",
                     f"{e}mine\n{b}tail\n", f"{b}x\n{b}y\n{e}tail\n", f"mine\n{e}tail\n"):
            write(self.md, text)
            self.setup_run()
            self.assertEqual(read(self.md), text)

    def test_a_missing_last_newline_does_not_duplicate_the_block(self):
        write(self.md, "keep this")
        self.setup_run()
        first = read(self.md)
        self.assertTrue(first.startswith("keep this\n<!-- web-excellence:cloud:begin -->\n"))
        self.setup_run()
        self.assertEqual(read(self.md), first)

    @unittest.skipIf(sys.platform == "win32", "needs POSIX links and modes")
    def test_links_are_left_alone_and_a_private_file_stays_private(self):
        shared = os.path.join(self.tmp, "shared.md")
        write(shared, "shared\n")
        os.makedirs(os.path.dirname(self.md))
        os.symlink(shared, self.md)
        self.setup_run()
        self.assertTrue(os.path.islink(self.md))
        self.assertEqual(read(shared), "shared\n")
        os.unlink(self.md)
        write(self.md, "private\n")
        os.chmod(self.md, 0o600)
        self.setup_run()
        self.assertIn("PROPOSE THE BUILD", read(self.md))
        self.assertEqual(os.stat(self.md).st_mode & 0o777, 0o600)

    def test_repo_hook_is_quiet_afterwards(self):
        self.setup_run()
        self.assertEqual(self.run_hook(CLAUDE_CODE_REMOTE="true"), "")


if __name__ == "__main__":
    unittest.main()
