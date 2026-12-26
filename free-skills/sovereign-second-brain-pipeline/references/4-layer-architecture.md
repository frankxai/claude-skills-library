# Four-layer architecture reference

This file expands the layer contracts summarized in `SKILL.md`. Use it when implementing a layer
or auditing an existing pipeline against the invariants at the end.

## Layer contracts

| Layer | Read by | Written by | Durability | Loss recovery |
|---|---|---|---|---|
| 1. Human Markdown vault | Human, agents, indexers | Human by hand, agents through `local_core` | Git history plus backups | Restore from git or backup |
| 2. Local-core agent memory MCP | Agents, hooks | Agents through MCP tools only | Backups | Restore from backup |
| 3. Local SQLite provenance recall | Agents, cockpit, search | Indexer and promotion job | Rebuildable | Rebuild from layers 1 and 2 plus sources |
| 4. Local archive staging multi-brain | Promotion job, agents | Import jobs | Disposable | Re-import from source export |

Two rules apply across every layer:

1. A derived layer never becomes the only copy of anything.
2. Every record carries a tier. A record without a tier is `PRIVATE`.

## Layer 1: vault conventions

### Frontmatter schema

| Key | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Stable identity, matches `^[a-z0-9][a-z0-9-]*$` |
| `title` | string | yes | Human-readable title |
| `type` | `note`, `moc`, `source`, `runbook` | yes | Drives rendering and index behavior |
| `tier` | `PUBLIC`, `INTERNAL`, `PRIVATE`, `SECRET` | yes | Missing means `PRIVATE` |
| `tags` | list of strings | no | Lowercase, hyphenated |
| `updated` | ISO date | yes | Date of the last content change |
| `source_ref` | string | no | Pointer to a provenance edge id or export hash |
| `secret_ref` | string | only for `SECRET` | `env:NAME` or `keychain:item`; never the value |

### Map of content

A MOC is a note with `type: moc`. It lists wikilinks to its domain notes, grouped by sub-topic.
Keep one MOC per domain. When a MOC grows past roughly 40 links, split it into two MOCs and link
them to each other.

### Wikilinks

Use `[[note-id]]` for internal links and `[[note-id|display text]]` when the display text differs.
Wikilinks are navigation only. They do not carry provenance; provenance lives in the edge table.

## Layer 2: local-core MCP contract

The server exposes four tools over stdio or streamable HTTP. Tool names and fields are stable so
hooks and agents can depend on them.

### `recall`

Request:

```json
{"query": "deploy rollback steps", "limit": 5, "tier_max": "INTERNAL"}
```

Response:

```json
{
  "items": [
    {"id": "mem-0042", "text": "Rollback runs the previous release tag.", "tier": "INTERNAL", "score": 0.81, "source": "note:runbook-public-deploy"}
  ],
  "truncated": false
}
```

Rules: `tier_max` defaults to `INTERNAL`. `SECRET` items are never returned by `recall`; a caller
that needs a secret resolves the pointer itself. `limit` is capped at 20.

### `remember`

Request:

```json
{"text": "The staging build refuses non-PUBLIC datasets.", "tier": "INTERNAL", "tags": ["deploy"], "source": "session:2026-12-26"}
```

Rules: reject empty text, reject text that matches a secret pattern, reject a `SECRET` tier unless
the text is a pointer (`secret_ref:` prefix). Write to `local_core` first, then append the
provenance edge, then update derived indexes.

### `forget`

Request:

```json
{"id": "mem-0042", "reason": "superseded by mem-0051"}
```

Writes a tombstone row with timestamp and reason. The original row stays for audit. `recall`
excludes tombstoned ids.

### `status`

Response fields: `memories`, `tombstones`, `by_tier`, `index_fresh`, `last_rebuild`, `schema_version`.

### Derived accelerators

Any vector index, embedding cache, or FTS mirror is an accelerator. Each one stores the
`local_core` schema version and a rebuild cursor. On startup, if the cursor is behind or the
schema version differs, rebuild from `local_core` before serving. A failed rebuild marks the
accelerator unavailable; `recall` falls back to the canonical scan.

## Prompt hook contract

The hook runs before a prompt is sent to a model. It reads a JSON object on stdin, writes context
to stdout, and exits 0. It must finish within its timeout budget or return nothing.

Input:

```json
{"prompt": "how do we roll back the public site", "session": "s-0001", "cwd": "/path/to/project"}
```

Output: either empty stdout, or a JSON array of recalled items. The caller injects the items as
context. A non-zero exit, invalid JSON, or timeout is treated as empty context.

Budget: 1.5 seconds total. The hook passes the remaining budget to the MCP call. Never retry inside
the hook; a retry doubles the worst case and blocks the prompt.

## Layer 3: provenance ledger

### Edge vocabulary

| `rel` | `src_kind` | `dst_kind` | Meaning |
|---|---|---|---|
| `derived_from` | `note` | `commit` | Note content came from a commit |
| `derived_from` | `note` | `export` | Note came from a chat or document export |
| `attached_to` | `asset` | `note` | Asset is referenced by a note |
| `cites` | `note` | `note` | Note cites another note |
| `supersedes` | `note` | `note` | Newer note replaces an older one |
| `promoted_from` | `note` | `staged` | Note was promoted from a staging pack |
| `remembered_from` | `memory` | `note` | Agent memory was derived from a note |

`evidence` holds the command, path, or hash that proves the edge, for example
`git show <commit>:docs/runbook.md` or `sha256:<hex>`. An edge without evidence is not written.

### Blob ledger rules

- `blobs.sha256` is the SHA-256 of the raw bytes. The row is inserted once and never updated.
- A note edit writes a new blob and updates `notes.body_sha256`. The old blob stays for audit.
- Deletion is a tombstone note or a `supersedes` edge, not a `DELETE` on `blobs`.

### Useful queries

Notes that came from a commit:

```sql
SELECT n.note_id, n.title, e.dst_id AS commit_sha, e.evidence
FROM edges AS e
JOIN notes AS n ON n.note_id = e.src_id
WHERE e.src_kind = 'note' AND e.rel = 'derived_from' AND e.dst_kind = 'commit'
ORDER BY n.updated_at DESC;
```

Assets attached to a note:

```sql
SELECT e.dst_id AS asset_sha256, e.evidence
FROM edges AS e
WHERE e.src_kind = 'asset' AND e.rel = 'attached_to' AND e.dst_id = :note_id;
```

Notes that supersede a given note:

```sql
SELECT src_id AS newer_note FROM edges
WHERE rel = 'supersedes' AND dst_id = :note_id;
```

### Integrity check

Run on a schedule and before a backup:

1. Every `notes.body_sha256` exists in `blobs`.
2. Every `notes_fts.note_id` exists in `notes`, and the counts match.
3. Recompute the SHA-256 of each blob file on disk and compare with the ledger.
4. Report notes whose `updated_at` is newer than their newest edge.

## Layer 4: staging and domain packs

### Pack layout

```
<staging-root>/
  <pack-name>/
    manifest.json
    README.md
    sections/
      <section-id>.md
```

### Manifest fields

| Field | Type | Notes |
|---|---|---|
| `pack` | string | Matches the folder name |
| `version` | integer | Increment on any section change |
| `tier` | tier | Highest tier among the sections |
| `entry` | string | Relative path to the entry note |
| `summary` | string | One paragraph used for pack selection |
| `sections` | list | `id`, `title`, `path`, `tokens` |
| `updated_at` | ISO date | Last change |

### Progressive disclosure levels

1. Pack selection: BM25 over `summary` across all packs. Return pack names and scores.
2. Entry note: read `entry` for the chosen pack. It states scope and links sections.
3. Section load: read only the sections named by the task. Never load every section by default.

### Promotion checklist

- [ ] Tier assigned and recorded in the vault frontmatter.
- [ ] Content hash computed and checked against existing blobs and notes.
- [ ] Vault note written with `id`, `title`, `type`, `tier`, `updated`.
- [ ] `local_core` entry written through `remember` when the item is agent-relevant.
- [ ] Provenance edge appended with evidence.
- [ ] Staged item marked `promoted` with the destination note id.
- [ ] Derived indexes updated or queued for rebuild.

## Backup and restore

| What | How | Restore test |
|---|---|---|
| Vault | Git remote plus encrypted backup | Clone to a temp dir and open in the editor |
| `local_core` | Snapshot the database file with WAL checkpoint | Open snapshot, run `status`, compare counts |
| Provenance ledger | Copy `provenance.db` after checkpoint | Run the integrity check |
| Staging | Not backed up | Re-import from the source export |

Restore drill: once a quarter, restore each canonical layer into a temp directory and run the
integrity check. Run the drill before relying on a backup.

## Invariants

1. No derived layer is the only copy of a record.
2. No record exists without a tier.
3. No `SECRET` value is stored; only a pointer.
4. No blob is updated or deleted.
5. No edge exists without evidence.
6. No public build includes a non-`PUBLIC` dataset.
7. No hook call blocks a prompt past its timeout.
8. No cockpit request is served without a valid Host, Origin where required, and token.
