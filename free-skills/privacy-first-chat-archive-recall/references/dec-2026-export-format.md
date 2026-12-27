# Chat export format reference, December 2026

This file records the export shapes the pipeline must handle, the parent-only mapping change,
the edge derivation algorithm, the media magic table, and the test vectors. All examples use
synthetic identifiers.

## Export layouts

### ChatGPT

| Layout | Members | Notes |
|---|---|---|
| Legacy single file | `conversations.json` | One JSON array of conversation objects |
| Sharded zip | `conversations-000.json`, `conversations-001.json`, ... | Zero-padded, contiguous from 000 |
| Shared | `shared_conversations.json` | Excluded from the archive index |
| Memory | `memories.json` | Cross-conversation memory, optional |
| Asset names | `conversation_asset_file_names.json` | Maps `file-<id>.dat` to original filename |
| Assets | `file-<id>.dat` | Binary media, extension is always `.dat` |

Rules for member discovery:

- Accept exactly one legacy `conversations.json` or one contiguous numbered shard set.
- Reject a zip that contains both legacy and numbered members.
- Reject members nested in a subfolder. Conversation members must sit at the zip root.
- Reject duplicate shard indexes and gaps (`000`, `002` without `001`).
- Reject duplicate conversation ids across shards.
- Ignore `shared_conversations.json` and any non-matching member.

### Claude

Claude exports arrive as `.jsonl` or a `.json` array. Each conversation carries `chat_messages`
with `sender` and `text`. Detect by the `chat_messages` key, not by file extension.

### Gemini

Gemini takeout ships HTML or JSON with a `conversations` or `turns` shape. Detect by the presence
of `turns` inside a conversation object. Normalize to the same internal record: id, title,
created_at, updated_at, messages of `(role, text)`.

### Format detection order

1. `.zip` with conversation members: ChatGPT.
2. `.jsonl`: Claude.
3. `.json` whose first 64 KB contains `"chat_messages"`: Claude.
4. `.json` whose first 64 KB contains `"mapping"`: ChatGPT.
5. `.json` whose first 64 KB contains `"turns"`: Gemini.
6. Anything else: raise, do not guess.

## Conversation object

```json
{
  "id": "c-0001",
  "title": "SQLite FTS5 ranking",
  "create_time": 1700000000.0,
  "update_time": 1700000010.0,
  "current_node": "a0",
  "mapping": {
    "root": {"id": "root", "parent": null, "message": null},
    "u0": {
      "id": "u0",
      "parent": "root",
      "message": {
        "author": {"role": "user"},
        "content": {"parts": ["How does bm25 rank rows in SQLite FTS5?"]},
        "create_time": 1700000000.0
      }
    },
    "a0": {
      "id": "a0",
      "parent": "u0",
      "message": {
        "author": {"role": "assistant"},
        "content": {"parts": ["FTS5 bm25 returns a negative score where lower is better."]},
        "create_time": 1700000001.0
      }
    }
  }
}
```

## Mapping node shapes

Older exports include both directions on every node:

```json
{"id": "u0", "parent": "root", "children": ["a0"], "message": {}}
```

December 2026 exports omit `children` and keep only `parent`:

```json
{"id": "u0", "parent": "root", "message": {}}
```

A parser that reads `node.get("children", [])` still runs but sees every node as a leaf. Branch
heads then look like every node, and branch selection fails or picks the wrong path. Derive the
children map from `parent` instead, and treat an explicit `children` list as a cross-check only.

## Edge derivation algorithm

```
children = {node_id: [] for node_id in mapping}
for node_id, node in mapping.items():
    parent = node.get("parent")
    if parent is None:
        continue
    if parent not in mapping:
        raise missing-parent(node_id, parent)
    children[parent].append(node_id)
for parent in children:
    children[parent].sort(key=(create_time_of_child, child_id))
```

Sorting by `(create_time, node_id)` makes sibling order deterministic when the export order
changes between downloads. `create_time` comes from `node.message.create_time`; a missing or
non-numeric value sorts as `0.0`.

### Validation diagnostics

| Diagnostic | Condition | Action |
|---|---|---|
| `missing-parent` | `node.parent` is not a key in `mapping` | Reject the conversation |
| `multiple-roots` | More than one node has `parent == null` | Reject the conversation |
| `cycle` | Walking parents revisits a node | Reject the conversation |
| `missing-current-node` | `current_node` is not in `mapping` | Reject the conversation |
| `no-single-head` | No `current_node` and more than one leaf | Keep the graph, mark branch unknown |

The cycle check must be iterative. Recursive walks hit Python's recursion limit on deep exports.

### Branch selection

1. If `current_node` is present and valid, walk `parent` pointers from it to the root and reverse.
2. Otherwise, if there is exactly one leaf (a node with no children), walk from that leaf.
3. Otherwise, keep the full graph in the source envelope and mark the selected branch unknown.
   Do not guess.

### Message text

- `content.parts` is a list. Keep only string parts, joined by a blank line, stripped.
- Non-string parts (images, tool payloads, pointers) stay in the preserved original JSON. Do not
  invent text for them.
- Roles: `user` maps to `human`, `assistant` stays `assistant`. `system` and `tool` nodes are
  skipped in the projected transcript but kept in the graph.

### Timestamps

`create_time` and `update_time` are epoch seconds as floats. Convert with
`datetime(1970, 1, 1, tzinfo=UTC) + timedelta(seconds=ts)`. Outlier values that overflow raise
`OverflowError` or `ValueError`; keep the conversation and leave the timestamp empty.

## Asset references and `.dat` media

Asset pointers appear as whole strings:

- `sediment://file-abc123`
- `file-service://file-def456`
- `metadata.attachments[].id` with a bare `file-abc123` value

Asset id pattern: `file[-_][A-Za-z0-9]+`. A pointer is a reference only when the whole string
matches; prose that mentions a pointer is not a reference.

### Magic bytes from the first 32 bytes

| Signature | Type |
|---|---|
| `89 50 4E 47 0D 0A 1A 0A` | `image/png` |
| `FF D8 FF` | `image/jpeg` |
| `GIF87a` or `GIF89a` | `image/gif` |
| `RIFF....WEBP` | `image/webp` |
| `RIFF....WAVE` | `audio/wav` |
| `%PDF-` | `application/pdf` |
| `PK\x03\x04` | `application/zip` |
| `OggS` | `audio/ogg` |
| `ID3` | `audio/mpeg` |
| `1A 45 DF A3` | `video/webm` |
| bytes 4..8 = `ftyp`, brand `avif` | `image/avif` |
| bytes 4..8 = `ftyp`, brand `heic` or `heix` | `image/heic` |
| bytes 4..8 = `ftyp`, brand `M4A ` | `audio/mp4` |
| bytes 4..8 = `ftyp`, other brand | `video/mp4` |
| anything else, or fewer than 12 bytes | `unknown` |

Never trust the `.dat` extension, the declared MIME type, or the original filename from
`conversation_asset_file_names.json`. The declared name is display metadata only.

### Bounded extraction caps

| Cap | Suggested value | On exceed |
|---|---|---|
| Bytes read for sniffing | 32 | Never read more for type detection |
| Hash per member | 64 MiB | Record `oversize`, do not read |
| Total hashed bytes per export | 2 GiB | Raise and stop the run |
| Members per export | 50,000 | Raise and stop the run |

Read the head with `handle.read(32)`. Hash the rest in 1 MiB chunks only when the member is under
the per-member cap. A declared `file_size` can lie; count actual bytes read.

```python
MAX_MEMBER_BYTES = 64 * 1024 * 1024
MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024
MAX_MEMBERS = 50_000


def index_media(zf: zipfile.ZipFile) -> dict:
    stats = {"members": 0, "hashed_bytes": 0, "oversize": 0, "sniffed": {}}
    for info in zf.infolist():
        if info.is_dir() or not info.filename.lower().endswith(".dat"):
            continue
        stats["members"] += 1
        if stats["members"] > MAX_MEMBERS:
            raise ValueError("export exceeds member cap")
        if info.file_size > MAX_MEMBER_BYTES:
            stats["oversize"] += 1
            continue
        if stats["hashed_bytes"] + info.file_size > MAX_TOTAL_BYTES:
            raise ValueError("export exceeds total extraction cap")
        with zf.open(info) as handle:
            head = handle.read(32)
            digest = sha256(head)
            while chunk := handle.read(1024 * 1024):
                digest.update(chunk)
        stats["hashed_bytes"] += info.file_size
        kind = sniff_media_type(head) or "unknown"
        stats["sniffed"][kind] = stats["sniffed"].get(kind, 0) + 1
    return stats
```

## Fail-closed reindex implementation

The full function referenced from `SKILL.md`. It expects the schema from `SKILL.md` and the
`stage1`, `stage2`, and `stage3_tags` functions.

```python
def load_filter(path: Path) -> dict:
    if not path.is_file():
        raise FilterError("filter list missing; refusing to reindex")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise FilterError(f"filter list unreadable: {exc}") from exc
    for key in ("classifier_version", "allow", "deny", "employer_terms"):
        if key not in data or not isinstance(data[key], (str, list)):
            raise FilterError(f"filter list missing or invalid key {key!r}")
    return data


def _meta(conn: sqlite3.Connection, key: str) -> str | None:
    row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row[0] if row else None


def _set_meta(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))


def reindex(conn: sqlite3.Connection, filter_path: Path, conversations, now: str) -> dict:
    f = load_filter(filter_path)
    fh = filter_hash(f)
    count, digest = exclusions_digest(conn)
    stored_count = _meta(conn, "exclusions_count")
    if stored_count is None and count > 0:
        raise FilterError("exclusions ledger has no recorded digest; restore before reindex")
    if stored_count is not None and (int(stored_count) != count or _meta(conn, "exclusions_digest") != digest):
        raise FilterError("exclusions ledger digest mismatch; restore before reindex")
    full = _meta(conn, "filter_sha256") != fh
    allow, deny, terms = set(f["allow"]), set(f["deny"]), list(f["employer_terms"])
    excluded = {r[0] for r in conn.execute("SELECT content_sha256 FROM exclusions")}
    kept = 0
    try:
        if full:
            for table in ("conversations_fts", "messages", "conversations"):
                conn.execute(f"DELETE FROM {table}")
        for convo in conversations:
            sha = convo["content_sha256"]
            if sha in excluded:
                continue
            decision = stage1(convo["id"], allow, deny)
            text, hits = convo["text"], []
            if decision == "keep":
                decision, text, hits = stage2(text, terms)
            if decision != "keep":
                conn.execute(
                    "INSERT OR IGNORE INTO exclusions (content_sha256, conversation_id, reason, recorded_at) VALUES (?, ?, ?, ?)",
                    (sha, convo["id"], decision, now),
                )
                for table in ("conversations_fts", "messages", "conversations"):
                    conn.execute(f"DELETE FROM {table} WHERE content_sha256 = ?", (sha,))
                excluded.add(sha)
                continue
            safe_title, title_hits = redact(convo["title"])
            safe_messages: list[tuple[str, str]] = []
            msg_hits: list[str] = []
            for role, msg_text in convo["messages"]:
                red_text, r_hits = redact(msg_text)
                safe_messages.append((role, red_text))
                msg_hits.extend(r_hits)
            safe_prompt_text = "\n\n".join(t for r, t in safe_messages if r == "user")
            safe_reply_text = "\n\n".join(t for r, t in safe_messages if r == "assistant")
            all_hits = set(hits) | set(title_hits) | set(msg_hits)
            tags = stage3_tags(convo) + (["redacted"] if all_hits else [])
            conn.execute(
                "INSERT OR REPLACE INTO conversations (content_sha256, conversation_id, title, created_at, updated_at, tags) VALUES (?, ?, ?, ?, ?, ?)",
                (sha, convo["id"], safe_title, convo["created_at"], convo["updated_at"], json.dumps(sorted(set(tags)))),
            )
            conn.execute("DELETE FROM messages WHERE content_sha256 = ?", (sha,))
            for seq, (role, msg_text) in enumerate(safe_messages):
                conn.execute("INSERT INTO messages (content_sha256, seq, role, text) VALUES (?, ?, ?, ?)", (sha, seq, role, msg_text))
            conn.execute("DELETE FROM conversations_fts WHERE content_sha256 = ?", (sha,))
            conn.execute(
                "INSERT INTO conversations_fts (content_sha256, title, prompt_text, reply_text) VALUES (?, ?, ?, ?)",
                (sha, safe_title, safe_prompt_text, safe_reply_text),
            )
            kept += 1
        bad = conn.execute("SELECT COUNT(*) FROM conversations WHERE content_sha256 IN (SELECT content_sha256 FROM exclusions)").fetchone()[0]
        if bad:
            raise FilterError("reindex invariant violated: excluded conversation present")
        count, digest = exclusions_digest(conn)
        _set_meta(conn, "filter_sha256", fh)
        _set_meta(conn, "exclusions_count", str(count))
        _set_meta(conn, "exclusions_digest", digest)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    return {"full_rebuild": full, "kept": kept, "excluded_total": count}
```

## Test vectors

Run these against a synthetic export before trusting a parser:

1. Two shards, three conversations: stream yields all three in shard order.
2. Shard set `000`, `002`: discovery raises `non-contiguous`.
3. Legacy `conversations.json` plus a numbered shard: discovery raises `ambiguous`.
4. Parent-only mapping with a branch (`u0 -> a0`, `u0 -> a1`, `current_node = a1`): selected path
   is `root, u0, a1`; children of `u0` are `[a0, a1]` sorted by `create_time`.
5. Mapping with `a.parent = "missing"`: validation reports `missing-parent`.
6. Mapping with `a.parent = "b"` and `b.parent = "a"`: validation reports `cycle`.
7. `.dat` starting with PNG bytes: sniffed `image/png`. `.dat` with random bytes: `unknown`.
8. `.dat` declared 100 MiB: recorded `oversize`, zero bytes read.
9. Conversation with an employer term: excluded, content hash recorded in the exclusions ledger.
10. Filter list edited to remove the employer term, then reindex: the excluded conversation stays
    excluded.
11. Filter list deleted, then reindex: raises `FilterError`.
12. Exclusions row deleted, then reindex: raises `FilterError` on digest mismatch.
13. Search for a term in a reply returns the conversation with a reply excerpt and a negative
    BM25 score ordered ascending.
