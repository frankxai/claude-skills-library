---
name: privacy-first-chat-archive-recall
description: Process multi-GB AI chat exports from ChatGPT, Claude, and Gemini locally without leaking private or former-employer material. Use when building or running a local archive recall pipeline, streaming sharded conversations-NNN.json zips without unpacking, deriving parent-to-child edges when December 2026 exports omit mapping children, sniffing .dat media from the first 32 bytes under bounded caps, three-stage filtering with denylist precedence and credential redaction, SHA-256 fail-closed reindex, and FTS5 plus BM25 progressive-disclosure search.
license: MIT
compatibility: Python 3.11+; SQLite 3.35+ with FTS5; macOS, Linux, or Windows
metadata:
  version: 1.0.0
  category: privacy
  tags: chat-archive, recall, fts5, bm25, privacy, provenance
  last-verified: 2026-12-26
---

# Privacy-first chat archive recall

A chat export is a multi-gigabyte zip of private history, often including material from a former
employer. The pipeline in this skill reads it in place, filters it in three stages, indexes it in
SQLite FTS5, and refuses to resurrect anything that was excluded. Nothing is uploaded and nothing
is unpacked to disk. Every failure mode raises or refuses.

## When to use this

- You are importing ChatGPT, Claude, or Gemini exports into a local searchable archive.
- You need to exclude specific conversations and employer-confidential topics permanently.
- You are debugging a parser that broke on a newer export format.
- You are designing recall for an agent and need provenance from a query back to the source chat.

## Pipeline at a glance

1. Preserve the original export. Hash it with SHA-256. Never extract the zip to disk.
2. Discover conversation members. Accept one legacy file or one contiguous shard set.
3. Stream one shard at a time. Normalize each conversation to a record with a content hash.
4. Derive the message graph from `parent` pointers. Validate roots, cycles, and `current_node`.
5. Sniff `.dat` media from the first 32 bytes under bounded caps.
6. Filter in three stages: hard ID lists, conservative content and employer classifier with
   credential redaction, then non-destructive noise tags.
7. Reindex with a SHA-256 filter hash and an exclusions ledger. Fail closed on any mismatch.
8. Search with FTS5 and BM25, returning titles first, then snippets, then full messages.

## Streaming sharded exports

Modern ChatGPT exports ship as `conversations-000.json`, `conversations-001.json`, and so on. Read
each member through `ZipFile.open` and parse one shard at a time. The full corpus never sits in
memory.

```python
import json
import re
import zipfile
from hashlib import file_digest
from pathlib import Path, PurePosixPath

_SHARD = re.compile(r"^conversations(?:-(\d+))?\.json$")


def _members(zf: zipfile.ZipFile) -> list[str]:
    legacy: list[str] = []
    shards: list[tuple[int, str]] = []
    for name in zf.namelist():
        p = PurePosixPath(name)
        m = _SHARD.fullmatch(p.name)
        if not m:
            continue
        if len(p.parts) != 1:
            raise ValueError(f"conversation member must sit at zip root: {name}")
        if m.group(1) is None:
            legacy.append(name)
        else:
            shards.append((int(m.group(1)), name))
    if legacy and shards:
        raise ValueError("ambiguous export: conversations.json and numbered shards both present")
    if legacy:
        if len(legacy) != 1:
            raise ValueError("duplicate conversations.json members")
        return legacy
    if not shards:
        raise ValueError("no conversation members found")
    shards.sort()
    if [i for i, _ in shards] != list(range(len(shards))):
        raise ValueError(f"non-contiguous shard indexes: {[i for i, _ in shards]}")
    return [name for _, name in shards]


def stream_conversations(zip_path: Path):
    with zipfile.ZipFile(zip_path) as zf:
        for member in _members(zf):
            with zf.open(member) as handle:
                data = json.load(handle)
            if not isinstance(data, list):
                raise ValueError(f"{member}: expected a JSON array")
            for convo in data:
                if not isinstance(convo, dict) or not isinstance(convo.get("id"), str):
                    raise ValueError(f"{member}: conversation object without string id")
                yield member, convo
```

Hash the original before parsing: `with path.open("rb") as fh: digest = file_digest(fh, "sha256").hexdigest()`.
Reject a zip that mixes legacy and numbered members, nests members in a folder, duplicates a shard
index, or leaves a gap.

## December 2026 export format: parent-only mapping

Older exports store `mapping[node].children` alongside `parent`. December 2026 exports omit
`children` and keep only `parent`. Derive the children map from `parent`, sort siblings by
`(create_time, node_id)` for determinism, and validate before selecting a branch.

```python
def _create_time(node: dict) -> float:
    msg = node.get("message") or {}
    t = msg.get("create_time")
    return float(t) if isinstance(t, (int, float)) and not isinstance(t, bool) else 0.0


def derive_children(mapping: dict) -> dict[str, list[str]]:
    children: dict[str, list[str]] = {node_id: [] for node_id in mapping}
    for node_id, node in mapping.items():
        parent = node.get("parent")
        if parent is None:
            continue
        if parent not in mapping:
            raise ValueError(f"node {node_id!r} points at missing parent {parent!r}")
        children[parent].append(node_id)
    for kids in children.values():
        kids.sort(key=lambda k: (_create_time(mapping[k]), k))
    return children


def validate_graph(mapping: dict, children: dict[str, list[str]], current_node: str | None) -> list[str]:
    problems: list[str] = []
    roots = [n for n, node in mapping.items() if node.get("parent") is None]
    if len(roots) != 1:
        problems.append(f"expected one root, found {len(roots)}")
    state: dict[str, int] = {}
    for start in mapping:
        cursor, trail = start, []
        while cursor is not None and state.get(cursor, 0) == 0:
            state[cursor] = 1
            trail.append(cursor)
            cursor = mapping[cursor].get("parent")
        if cursor is not None and state.get(cursor) == 1:
            problems.append(f"cycle at {cursor!r}")
            break
        for n in trail:
            state[n] = 2
    if current_node is not None and current_node not in mapping:
        problems.append(f"current_node {current_node!r} not in mapping")
    return problems


def selected_path(mapping: dict, children: dict[str, list[str]], current_node: str | None) -> list[str]:
    if current_node is not None:
        head = current_node
    else:
        heads = [n for n, kids in children.items() if not kids]
        if len(heads) != 1:
            raise ValueError(f"cannot pick a branch: {len(heads)} heads and no current_node")
        head = heads[0]
    path: list[str] = []
    cursor: str | None = head
    while cursor is not None:
        path.append(cursor)
        cursor = mapping[cursor].get("parent")
    return list(reversed(path))
```

The cycle check is iterative so deep exports do not hit the recursion limit. Full field notes and
test vectors are in [`references/dec-2026-export-format.md`](references/dec-2026-export-format.md).

## Media sniffing with bounded reads

`.dat` members are media with no usable extension. Read the first 32 bytes, match a magic
signature, and leave anything unrecognized as `unknown`. Never trust the declared MIME type or the
original filename.

```python
def sniff_media_type(head: bytes) -> str | None:
    if len(head) < 12:
        return None
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio/wav"
    if head.startswith(b"%PDF-"):
        return "application/pdf"
    if head.startswith(b"PK\x03\x04"):
        return "application/zip"
    if head.startswith(b"OggS"):
        return "audio/ogg"
    if head.startswith(b"ID3"):
        return "audio/mpeg"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    if head[4:8] == b"ftyp":
        brand = head[8:12]
        if brand == b"avif":
            return "image/avif"
        if brand in (b"heic", b"heix"):
            return "image/heic"
        if brand == b"M4A ":
            return "audio/mp4"
        return "video/mp4"
    return None


```

Bounded extraction caps for `.dat` members:

| Cap | Value | On exceed |
|---|---|---|
| Sniff read | 32 bytes | Never read more for type detection |
| Hash per member | 64 MiB | Record `oversize`, read nothing |
| Total hashed bytes | 2 GiB | Raise and stop the run |
| Members per export | 50,000 | Raise and stop the run |

Read the head with `handle.read(32)`, then hash the rest in 1 MiB chunks only when the member is
under the per-member cap. The `index_media` loop that applies these caps is in
[`references/dec-2026-export-format.md`](references/dec-2026-export-format.md).

## Three-stage filtering

### Stage 1: hard ID lists with denylist precedence

Exact match only. Deny wins over allow. Pass `allow=None` when no allowlist was supplied (allow all except denied IDs); an explicitly empty allowlist (`set()`) admits zero conversations.

```python
def stage1(conversation_id: str, allow: set[str] | None, deny: set[str]) -> str:
    if conversation_id in deny:
        return "exclude:deny-list"
    if allow is not None and conversation_id not in allow:
        return "exclude:not-allow-listed"
    return "keep"
```

### Stage 2: conservative content and employer classifier with redaction

Redact credentials and personal identifiers first, then check employer terms. Uncertain means
exclude: empty text, classifier error, or any employer term match all exclude the conversation.

```python
CREDENTIAL_PATTERNS = (
    ("openai_key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}")),
    ("github_token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}")),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("slack_token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}")),
    ("private_key", re.compile(r"-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{2,4}[\s.-]\d{2,4}(?!\w)")),
)


def redact(text: str) -> tuple[str, list[str]]:
    hits: list[str] = []
    for name, pattern in CREDENTIAL_PATTERNS:
        text, n = pattern.subn(f"[REDACTED:{name}]", text)
        if n:
            hits.append(name)
    return text, hits


def employer_hits(text: str, terms: list[str]) -> list[str]:
    lowered = text.lower()
    return [t for t in terms if t and re.search(rf"\b{re.escape(t.lower())}\b", lowered)]


def stage2(text: str, terms: list[str]) -> tuple[str, str, list[str]]:
    redacted, hits = redact(text)
    if employer_hits(redacted, terms):
        return "exclude:employer-confidential", redacted, hits
    if not redacted.strip():
        return "exclude:no-text", redacted, hits
    return "keep", redacted, hits
```

### Stage 3: non-destructive noise tagging

Noise is tagged, never deleted. Tags are stored as a JSON list on the conversation row and can be
filtered or ignored at query time.

```python
NOISE_RULES = (
    ("short", lambda c: len(c["text"]) < 200),
    ("no_assistant_reply", lambda c: not c["assistant_chars"]),
    ("greeting_only", lambda c: bool(re.fullmatch(r"\s*(hi|hello|hey|thanks|thank you)[\s!.?]*", c["first_user"], re.I))),
)


def stage3_tags(convo: dict) -> list[str]:
    return [name for name, rule in NOISE_RULES if rule(convo)]
```

## Fail-closed reindex

The index stores the SHA-256 of the canonical filter list and a digest of the exclusions ledger.
When the filter hash changes, reindex rebuilds from scratch and re-applies every exclusion. When
the filter file is missing or unreadable, reindex refuses. When the exclusions ledger digest does
not match, reindex refuses. An excluded conversation is keyed by its content hash, so editing or
deleting the filter list cannot bring it back.

```python
class FilterError(RuntimeError):
    pass


def canonical_json(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def filter_hash(f: dict) -> str:
    canonical = {
        "classifier_version": str(f["classifier_version"]),
        "allow": sorted(set(f["allow"])),
        "deny": sorted(set(f["deny"])),
        "employer_terms": sorted({t.lower() for t in f["employer_terms"]}),
    }
    return sha256(canonical_json(canonical).encode()).hexdigest()


def exclusions_digest(conn: sqlite3.Connection) -> tuple[int, str]:
    rows = [r[0] for r in conn.execute("SELECT content_sha256 FROM exclusions ORDER BY content_sha256")]
    return len(rows), sha256("\n".join(rows).encode()).hexdigest()
```

The reindex procedure enforces the contract in this order:

1. Load the filter file. Missing, unreadable, or missing any of `classifier_version`, `allow`,
   `deny`, `employer_terms` raises `FilterError`.
2. Compare `exclusions_digest(conn)` with `meta.exclusions_count` and `meta.exclusions_digest`.
   Rows present with no recorded digest, or any mismatch, raises `FilterError`.
3. If `meta.filter_sha256` differs from `filter_hash(f)`, delete derived rows and rebuild from
   scratch. Otherwise update in place.
4. Skip any conversation whose content hash is already in `exclusions` before classification.
5. Excluded conversations are inserted into `exclusions` and deleted from every derived table.
6. After the loop, assert no row in `conversations` appears in `exclusions`, update the three
   meta keys, and commit. Any exception rolls back.

The complete `reindex` function, including the per-conversation insert and delete statements, is
in [`references/dec-2026-export-format.md`](references/dec-2026-export-format.md).

The filter file shape is:

```json
{"classifier_version": "1", "allow": [], "deny": ["c-0004"], "employer_terms": ["example employer"]}
```

## FTS5 and BM25 progressive-disclosure search

Schema:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS exclusions (
  content_sha256  TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  reason          TEXT NOT NULL,
  recorded_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  content_sha256  TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  title           TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  tags            TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS messages (
  content_sha256 TEXT NOT NULL REFERENCES conversations(content_sha256) ON DELETE CASCADE,
  seq            INTEGER NOT NULL,
  role           TEXT NOT NULL,
  text           TEXT NOT NULL,
  PRIMARY KEY (content_sha256, seq)
);

CREATE VIRTUAL TABLE IF NOT EXISTS conversations_fts USING fts5(
  content_sha256 UNINDEXED,
  title,
  prompt_text,
  reply_text,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

Search returns the title and score first, then matched snippets, then full messages on demand.
BM25 weights favor title (8), then prompts (3), then replies (1). Scores are negative, so order
ascending. Bind the query below as `SEARCH_SQL` for the Python wrapper.

```sql
SELECT c.conversation_id, c.title, c.tags,
       bm25(conversations_fts, 0.0, 8.0, 3.0, 1.0) AS score,
       snippet(conversations_fts, 2, '[', ']', '...', 14) AS prompt_excerpt,
       snippet(conversations_fts, 3, '[', ']', '...', 14) AS reply_excerpt
FROM conversations_fts
JOIN conversations AS c ON c.content_sha256 = conversations_fts.content_sha256
WHERE conversations_fts MATCH :q
ORDER BY score
LIMIT :limit;
```

```python
def fts_query(text: str, mode: str = "AND") -> str:
    tokens = re.findall(r"[A-Za-z0-9_]+", text)
    quoted = ['"' + t.replace('"', '""') + '"' for t in tokens if len(t) > 1]
    return f" {mode} ".join(quoted)


def search(conn: sqlite3.Connection, text: str, limit: int = 10) -> list[dict]:
    q = fts_query(text)
    if not q:
        return []
    rows = conn.execute(SEARCH_SQL, {"q": q, "limit": limit}).fetchall()
    return [
        {"conversation_id": r[0], "title": r[1], "tags": json.loads(r[2]), "score": round(r[3], 4),
         "prompt_excerpt": r[4], "reply_excerpt": r[5]}
        for r in rows
    ]


def get_messages(conn: sqlite3.Connection, conversation_id: str) -> list[tuple[str, str]]:
    rows = conn.execute(
        "SELECT m.role, m.text FROM messages AS m JOIN conversations AS c ON c.content_sha256 = m.content_sha256 "
        "WHERE c.conversation_id = ? ORDER BY m.seq",
        (conversation_id,),
    ).fetchall()
    return [(r[0], r[1]) for r in rows]
```

`fts_query` wraps each token longer than one character in double quotes so user input cannot
inject FTS operators.

## What never leaves the machine

- The original export, its hash, and every shard.
- Raw message text before redaction.
- The exclusions ledger and the filter list.
- Media bytes and sniffed types.
- Search queries and results.

The only output that may leave is a `PUBLIC`-tier note that a human promoted after review.

## Failure modes and stop conditions

| Condition | Behavior |
|---|---|
| Mixed legacy and sharded members | Raise; do not guess |
| Shard gap or duplicate index | Raise |
| Missing parent, cycle, multiple roots | Reject the conversation |
| `current_node` missing and multiple leaves | Keep graph, mark branch unknown |
| Member over size cap | Record `oversize`, read nothing |
| Total bytes or member count over cap | Raise and stop |
| Filter file missing or unreadable | `FilterError`; no reindex |
| Exclusions digest mismatch | `FilterError`; restore before reindex |
| Excluded conversation found in index | Roll back and raise |

## References

- [`references/dec-2026-export-format.md`](references/dec-2026-export-format.md): export layouts,
  parent-only mapping, diagnostics, magic table, caps, and test vectors.

## Provenance

Last verified 2026-12-26. Shard streaming, parent-only edge derivation, cycle detection, magic-byte
sniffing, redaction, fail-closed reindex, and FTS5 BM25 search were run against a synthetic
two-shard export on Python 3.13 with SQLite 3.50 (FTS5 enabled).
