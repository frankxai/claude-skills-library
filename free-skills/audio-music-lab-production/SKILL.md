---
name: audio-music-lab-production
description: "Designs hands-on music and audio production labs using worked stem pairs, arrangement breakdowns, active listening rubrics, and rights hygiene rather than passive prose. Use when authoring audio production modules, synth/DAW tutorials, or AI-assisted songwriting courses."
license: MIT
metadata:
  family: education-intelligence
  version: "1.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Audio and Music Lab Production

Teach music creation, mixing, sound design, and AI-assisted audio workflows through playable stems, A/B arrangement contrasts, and focused rhythmic or tonal decisions rather than vague aesthetic adjectives.

Grounded in interactive browser-first music pedagogy patterns (inspired by Ableton's *Learning Music* progressive Beat/Scale/Chord/Structure flow).

## Activation Conditions
- Creating curriculum units, critiques, or guided studio workshops for musicians, sound designers, or AI audio creators.
- Replacing text-heavy music theory essays with runnable ears-on exercises, stem comparisons, and measurable mix checkpoints.

## Context Requirements
1. Target student level and toolkit (acoustic instruments, DAW workflow, AI synthesis/generation tools, or hybrid stems).
2. Real audio references, stem pairs (`before-fix` vs `after-fix`), BPM/key specs, or verified project files.
3. Explicit commercial licensing, stem provenance, and AI training rights posture for any distributed samples.

## Decision Rules
1. **Ears-on contrast before theory vocabulary:** Let the learner hear or manipulate an actual groove change, bassline clash, or dynamic compression failure before naming harmonic modes or DSP math.
2. **Scope each studio lab to one concrete sonic problem:** Teach pocket vs grid quantization, vocal carving vs synth pad masking, or song energy transition in one tight 30-minute exercise rather than surveying an entire DAW manual.
3. **Require paired stem or parameter checks:** Every lab ships both a flawed reference mix/prompt (`starter_mix` with clear clash) and an adjusted reference (`solution_mix`), plus concrete listening criteria (for example: check mono compatibility, kick/bass sub masking around 60-90 Hz, chorus dynamic lift).
4. **Separate creative generation from rights verification:** Explicitly document sample clearances, commercial distribution posture, and generated-stem ownership boundaries so learners never ship unclear tracks.
5. **Honest asset readiness:** If audio stems or playable web audio widgets are not yet synthesized or cleared, mark stem slots as `pending-audio-render` instead of linking broken players or stock placeholders.

## Output Contract
Produce a studio lab folder or document containing:
1. Plain listening problem hook (`starter` clash -> target lift), BPM/key metadata, and honest runtime.
2. Two to three focused studio steps (Predict -> Listen/A-B -> Adjust -> Export check).
3. Objective listening & mix rubric + Educator-only misconception diagnosis key (confusing loudness with punch, over-compressing transient dynamics).
4. Explicit stem manifest listing `ready` vs `pending-audio-render` files and rights posture.

## Worked Examples
**Good Audio Lab Check:**
- *Setup:* 122 BPM house groove where kick sub (55 Hz) and bass sustain collide.
- *Task:* Compare `stem-A-unfiltered.wav` vs `stem-B-sidechain-carve.wav`, predict which frequency band restores kick transient punch, then test a 3 dB dip vs sidechain ducking on the bass group.
- *Educator Key:* Confusing overall peak meter gain (`-1 dBFS`) with low-end masking -> inspect spectrum between 50-100 Hz rather than lowering master fader.

**Bad Draft:**
- *"Step 1: Feel the cosmic vibration of your track. Use transformative AI prompts to generate breathtaking sonic landscapes."*

## Failure Modes
- Writing walls of music-theory definitions with zero playable patterns or A/B audio checks.
- Claiming audio lessons or stems are live when the actual WAV/MP3 files are not yet rendered or verified.
- Omitting clear licensing notes when mixing proprietary DAW stems with generative AI tracks.

## Evaluation Fixtures
1. **Fixture AML-01 (No Fake Media):** Refuses to declare audio modules ready when stem files are missing; labels pending slots cleanly (`pending-audio-render`).
2. **Fixture AML-02 (Active Decision):** Learner must diagnose a real mix/arrangement trade-off rather than reading passive prompt adjectives.

---
Built on SIP
