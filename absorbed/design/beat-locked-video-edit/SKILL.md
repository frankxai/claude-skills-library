---
name: beat-locked-video-edit
description: "Fit a verified beat grid to a music track, cut video to it in Remotion or another code renderer, and measure the finished render against the music. Use when a promo, reel or music video must cut on the beat, or when finished cuts feel early, late or jittery."
license: Apache-2.0
---

# Beat-locked video edit

Music comes first. Do not storyboard until the grid below has passed, and when the running time does not fit the music, change timing rather than the approved copy.

## 1. Fit the grid

Tempo detectors return a BPM number that can be a few percent off, which drifts by whole beats over a minute. The list of beat times they return is usually sound, so fit a line through it:

`t_i = t0 + i * T`, solved by least squares over every detected beat. BPM is `60 / T`.

- Largest residual within 15 ms: one grid covers the track.
- Larger: the tempo changes. Split at the change and fit each section with its own `t0` and `T`.
- Score the half-speed, normal and double-speed grids against real drum hits and keep the best. Do not choose by ear.
- When vocals or bass bury the drums, separate the percussion first and detect on that.

| Check | Pass |
|---|---|
| Grid beats that land on a real transient | 98% or more |
| Mean absolute error | under 10 ms |
| Drift over the whole track | under 5 ms |
| Beat zero | sits on an audible attack |

Save the candidates, the winner and the reason beside the project. That file is the audit trail for each cut.

## 2. Decide what lands where

- Kick (40 to 160 Hz) suits impact. Snare (150 to 500 Hz body with a 1 to 3 kHz crack) suits a swap or a cut. Hi-hat (6 to 14 kHz) sets how busy small motion may be.
- Detected hits are candidates, not triggers. Moving the whole frame on every kick reads as camera shake.
- Allow at most three full-frame impacts per film, on the strongest measured hits, at least 16 beats apart. Other beat motion belongs to the subject: the card, the title, the number.
- Put the quiet passage under the brand moment.

## 3. Write time in beats

```ts
export const beatT = (n: number) => SOURCE_BEAT0 + OUTPUT_AUDIO_OFFSET_SEC + n * T;
export const beatF = (n: number) => Math.round(beatT(n) * FPS);
```

- Keep seconds as floats until this last rounding. Early rounding accumulates.
- Regular cuts use the grid. A lone accent or the final freeze uses the measured transient.
- Align a clip or sound effect by its internal peak, not by the start of its file.

## 4. Measure the render

Extract the audio from the finished file, fit the grid again, and compare each planned cut with the nearest measured beat.

- 3 frames or less passes and 1.5 is the target. Anything above 3 is fixed and rendered again.
- The same offset on every cut points to encoder delay, not to bad analysis. Measure it by cross-correlating the source track with the rendered audio and store it in `OUTPUT_AUDIO_OFFSET_SEC`. Leave `SOURCE_BEAT0` alone, or the next codec change corrects twice.
- Report analysis error and frame rounding separately. At 30 fps rounding alone reaches 16.7 ms, so never claim tighter visual sync than the frame rate allows.

## Receipt

State BPM, `t0`, worst residual, grid match, worst cut error in frames, and the output offset. Without the post-render table the edit is "cut to a planned grid", not "beat-synced". Check that the track is licensed for the channel before publishing.

## Provenance

Re-expressed from `Vincentwei1021/video-shotcraft`, `references/music-beat-sync.md`, at `ab34074c46f78e9bce3ea8455203d5c684f136eb` (Apache-2.0). The fit, thresholds, impact limits and offset split are upstream's. The receipt wording and the licence check are estate rules. We have not benchmarked the thresholds ourselves.

Built on SIP.
