# Packet invariants

## Boundary checks precede retrieval

Apply the tenant and purpose rules even when the class permits a destination. These are maximum permissions.

| Class | Local | Hybrid cloud | Public edge |
| --- | --- | --- | --- |
| Public or internal | Allow | Allow | Allow |
| Private or unlabelled | Allow | Allow | Deny |
| Secret or regulated | Allow | Deny | Deny |

An unknown boundary permits local processing only. Reject unknown classes until classified. An internal fact eligible for edge computation still needs an authorized reader. Keep L0 at or below 8,192 UTF-8 bytes.

## Two clocks

Filter by what was recorded at the knowledge cutoff. Then test when each fact applied. For a history with transaction intervals, both clocks use inclusive starts and exclusive ends. A correction recorded Friday about Monday cannot appear in a replay of Tuesday’s knowledge.

- Require `validFrom <= asOf < validTo` for bounded records. Treat absent endpoints as open only when the schema permits it. Interpret date-only values at UTC midnight.
- Reject invalid calendar dates. Malformed starts are not yet valid. Malformed ends are expired.
- Resolve `supersedes` only among surviving records. For C replacing B replacing A, retain C if all qualify. If C expired, retain B. Exclude every member of a cycle.

## Exact budget check

In a JavaScript validator use `Math.ceil(rendered.length / 4)` for the deterministic UTF-16 estimate. Use the provider tokenizer separately for actual context limits and billing. Join complete rendered passages with two newline characters. With a budget of two, `abcd` and `efgh` cost three together because ten code units include the separator. Keep the higher-ranked passage and mark the other `over-budget`.

Escape ampersands, angle brackets and quotes before interpolation. A passage containing a mixed-case closing tag must remain one text node. Include the entire wrapper in the estimate. Enforce tool restrictions independently of model behavior.

## Replay and deletion

Hash the canonical serialization of normalized included metadata, excluded metadata and rendered text with SHA-256. Pin encoding, ordering, schema and compiler revision. Use the same compiler for verification. A digest checks equality and cannot grant permission. Keep the full receipt private, including names of denied records.

Use one packet ID for the same approved scope in Claude Code and Codex. Put standing rules in `CLAUDE.md` and `AGENTS.md` respectively. Pass retrieved evidence through a data channel. If either adapter needs broader access, refuse delivery. On deletion, invalidate derived summaries and record acknowledgements from every projection. A missing acknowledgement leaves deletion pending.
