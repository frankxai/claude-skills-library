---
name: branch-landing-protocol
description: "Close out completed worktree branches cleanly: verify repo gates green, check base-branch drift, pick one explicit landing path (draft PR, ready PR, preserved worktree with receipt, or clean discard), and never orphan dirty branches."
license: MIT
---

# Branch landing protocol

A branch is not finished when the last edit compiles; it is finished when its verification state, PR state, and worktree disposition are cleanly resolved.

## Landing sequence

1. **Run repo gates first:** confirm tests, lint, and format checks pass (`git status` clean of stray scratch files) before touching any remote branch.
2. **Check base drift and PR cap:** verify `origin/main` commits ahead and confirm the repository stays within the 3-PR-per-harness budget before opening a new PR.
3. **Choose one explicit landing path:**
   - **Open draft PR (default for autonomous runs):** push `agent/<harness>/<scope>`, open `--draft` PR with Rung 4 test evidence and explicit `Gap:`, and verify CI triggers cleanly.
   - **Promote to ready:** only when CI + cross-vendor review + rendered checks pass; never merge autonomously without Frank's explicit button.
   - **Keep worktree with receipt:** if blocked on an upstream dependency or human decision, write a concise status note (`DONE / CHANGED / BLOCKED / NEXT`) so the next session resumes cleanly.
   - **Clean discard:** only with explicit operator confirmation when an experiment is superseded.
4. **Confirm primary checkout untouched:** never leave uncommitted debris or switched branches in the user's main repo directory.

## Provenance

Re-expressed from `obra/superpowers` (`22f0b463e7a5e579904dd6211a520321035526f7`, MIT) `finishing-a-development-branch` four-option closeout protocol, tailored to Starlight worktrees, 3-PR cap, and draft-PR governance.

Built on SIP.
