---
name: streaming-ui-parser
description: "Render model-generated UI, Markdown or structured output while it is still streaming, without flicker, half-parsed errors or early side effects. Use when building a generative UI client, a streaming chat renderer or a partial JSON view, or when streamed output differs from the reloaded version."
license: MIT
---

# Streaming UI parser

One property governs the design: **when the stream ends, the result equals parsing the whole text at once.** If a reload looks different from the live stream, this property is broken.

## Rules

1. **Split settled from pending.** A unit is settled when its terminator has arrived and the next character cannot extend it. Check your grammar for lookahead: a line that may continue on the next line is not settled at the newline.
2. **Parse settled units once.** Cache them. On each chunk, parse only the pending tail. Reparsing everything on every chunk is quadratic and causes the flicker.
3. **Close the tail on a copy.** Finish an open string, taking care when the chunk ends in the middle of an escape, then close brackets in reverse order. If the tail still does not parse, render nothing for it. Never write the closers back into the buffer.
4. **Pending never replaces settled.** A repaired fragment that reuses a settled name is dropped until it completes.
5. **Watch the prefix.** Late input, such as a code fence that opens after some text, can change the meaning of what came before. When the prepared text no longer begins with the settled prefix, discard the cache and parse from the start.
6. **Leave out unresolved references.** Omit a child that has not arrived. A hole or an error box in its place flashes on every render.
7. **Side effects wait for the end.** Queries, mutations, navigation and tool calls do not run from a partial program. A truncated argument is still a valid argument, and that is the danger: `delete("a")` may be the start of something else.
8. **The host declares the end.** Finalise on the transport's signal, not on a guess from the text. A dropped connection is not an end signal; mark the output as incomplete.
9. **Keep what the user changed.** A default from a truncated statement is replaced when the full one arrives, unless the user has edited that field meanwhile.

## Tests

Take a corpus of real outputs. For each one:

- split at every single character position, feed the two parts, and compare with the batch parse
- feed it one character at a time and assert that no chunk throws
- include a string cut inside an escape, a fence that arrives late, a construct that continues on the next line, and a name defined twice
- assert that the count of executed side effects is zero before the end signal

Settled units keep their identity between chunks, so keyed components do not remount.

## Security

Streamed output is untrusted input. Render through an allowlist of components, sanitise links and HTML on the partial render as well as the final one, and require user confirmation for a destructive action even after the stream has ended.

## Provenance

Re-expressed from `thesysdev/openui`, `spec/language.md` section 4 and its streaming fixtures, at `bc6ce32001122192aefd327786685fc941cc9ad5` (MIT). Upstream specifies one language; this version applies to any incremental format. Rules 1 to 9 generalise upstream. Splitting at every position, handling a dropped connection and the security section are ours.

Built on SIP.
