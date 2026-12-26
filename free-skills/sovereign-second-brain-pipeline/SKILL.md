---
name: sovereign-second-brain-pipeline
description: Design and operate a local-first second brain in four layers, a human Markdown vault, a local-core agent memory MCP, a SQLite provenance recall ledger, and a staged multi-brain archive. Use when building or auditing personal knowledge pipelines, agent memory servers, provenance indexes, or private cockpits, and when deciding how notes, chat archives, and agent memory may cross into a public deploy. Covers access tiers, build-time refusal, fail-closed deploy scanning, and loopback-only cockpit security.
license: MIT
compatibility: Python 3.11+ or Node 20+; SQLite 3.35+ with FTS5; macOS, Linux, or Windows
metadata:
  version: 1.0.0
  category: knowledge-systems
  tags: second-brain, agent-memory, provenance, privacy, sqlite
  last-verified: 2026-12-26
---

# Sovereign second brain pipeline

A second brain that agents can read and write without leaking is four local layers behind one
boundary. Two layers are canonical and two are derived. The boundary rule is simple: data carries
an access tier, and only `PUBLIC` data may cross into a public deploy. Everything else stays on
the machine.

## When to use this

- You are designing or auditing a personal knowledge system that both a human and agents use.
- You are building an agent memory server and need a canonical store plus rebuildable indexes.
- You need provenance: which note came from which commit, asset, or chat export.
- You are about to publish a site, starter kit, or zip bundle built from a private vault.
- You are exposing a local dashboard and need it reachable only from the same machine.

## The four layers

| Layer | Canonical store | Format | Rebuildable from | Owns |
|---|---|---|---|---|
| 1. Human Markdown vault | `<vault-root>` | `.md` files, wikilinks, MOCs, frontmatter | git history | Human-authored knowledge |
| 2. Local-core agent memory MCP | `local_core` | SQLite or JSONL behind one MCP server | backups | Agent-written facts and preferences |
| 3. Local SQLite provenance recall | `provenance.db` | Immutable blob ledger, FTS5, edge table | layers 1 and 2 plus sources | Lineage and search |
| 4. Local archive staging multi-brain | `<staging-root>` | Domain packs with manifests | source exports | Imports before promotion |

The rule that keeps the system honest: layers 3 and 4 can be deleted and rebuilt. Layers 1 and 2
cannot. If a derived index is lost, rebuild it. If `local_core` is lost, restore it from backup.

### Layer 1: human Markdown vault

Plain files in a folder, opened in any editor that understands Markdown and wikilinks (Obsidian is
the common choice). No proprietary database sits between the human and the text.

- One note per concept. The filename is stable; the `id` in frontmatter is the identity.
- Wikilinks (`[[note-id]]`) are navigation. A map of content (MOC) is a note with `type: moc` that
  links its domain notes. One MOC per domain, no deeper than two hops.
- Frontmatter carries the access tier. A note without a tier is treated as `PRIVATE`.
- No binaries in the vault. Attachments live in the archive layer and are referenced by SHA-256.

```yaml
---
id: runbook-public-deploy
title: Public deploy runbook
type: note
tier: INTERNAL
tags: [deploy, release]
updated: 2026-12-26
---
```

### Layer 2: local-core agent memory MCP

`local_core` is the canonical store for what agents remember. Derived accelerators (vector index,
embedding cache, FTS mirror) are replaceable: each one must rebuild from `local_core` alone, and a
missing accelerator never loses a memory.

| Tool | Input | Effect |
|---|---|---|
| `recall` | `query`, `limit`, `tier_max` | Returns ranked memories at or below `tier_max` |
| `remember` | `text`, `tier`, `tags`, `source` | Validates tier, writes `local_core`, appends a provenance edge |
| `forget` | `id`, `reason` | Writes a tombstone; never hard-deletes |
| `status` | none | Counts, index freshness, last rebuild time |

Write path: validate tier, write `local_core`, append the provenance edge, then update derived
indexes as best effort. Read path from a prompt hook: call `recall` with a hard timeout and return
an empty list on timeout or error. The hook must never block the prompt.

```python
import json
import subprocess

RECALL_TIMEOUT_S = 1.5


def recall_for_prompt(prompt: str, command: list[str], timeout: float = RECALL_TIMEOUT_S) -> list[dict]:
    request = json.dumps({"query": prompt[:2000], "limit": 5})
    try:
        proc = subprocess.run(command, input=request, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return []
    if proc.returncode != 0:
        return []
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return []
    return data if isinstance(data, list) else []
```

### Layer 3: local SQLite provenance recall

One SQLite file holds an immutable blob ledger, a notes table, a provenance edge table, and an
FTS5 index. Blobs are content-addressed and never updated. A changed note is a new blob plus a new
edge. Edges record where a note came from: a git commit, an asset hash, a source export, or a
derived note.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS blobs (
  sha256     TEXT PRIMARY KEY,
  bytes      INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  note_id     TEXT PRIMARY KEY,
  path        TEXT NOT NULL UNIQUE,
  tier        TEXT NOT NULL CHECK (tier IN ('PUBLIC','INTERNAL','PRIVATE','SECRET')),
  title       TEXT NOT NULL,
  body_sha256 TEXT NOT NULL REFERENCES blobs(sha256),
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS edges (
  src_kind TEXT NOT NULL,
  src_id   TEXT NOT NULL,
  rel      TEXT NOT NULL,
  dst_kind TEXT NOT NULL,
  dst_id   TEXT NOT NULL,
  evidence TEXT NOT NULL,
  PRIMARY KEY (src_kind, src_id, rel, dst_kind, dst_id)
);

CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
  note_id UNINDEXED,
  title,
  body,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

Query with BM25. `bm25()` returns negative scores where lower is better, so order ascending. The
tier filter is part of the query, not a post-filter.

```sql
SELECT n.note_id, n.path, n.tier,
       bm25(notes_fts, 0.0, 4.0, 1.0) AS score,
       snippet(notes_fts, 2, '[', ']', '...', 12) AS excerpt
FROM notes_fts
JOIN notes AS n ON n.note_id = notes_fts.note_id
WHERE notes_fts MATCH :q
  AND n.tier IN ('PUBLIC', 'INTERNAL', 'PRIVATE')
ORDER BY score
LIMIT :limit;
```

Build the `MATCH` string from quoted tokens so user input cannot inject FTS operators:

```python
import re


def fts_query(text: str, mode: str = "AND") -> str:
    tokens = re.findall(r"[A-Za-z0-9_]+", text)
    quoted = ['"' + t.replace('"', '""') + '"' for t in tokens if len(t) > 1]
    return f" {mode} ".join(quoted)
```

### Layer 4: local archive staging multi-brain

Imports land in staging before they reach the vault or `local_core`. Staging is organized as
domain packs. Each pack has a manifest, an entry note, and section files. Progressive disclosure
means a reader loads the pack summary first, then the entry note, then only the sections a task
needs.

```json
{
  "pack": "finance-ops",
  "version": 3,
  "tier": "INTERNAL",
  "entry": "README.md",
  "summary": "Cashflow model, vendor list, and invoice cadence for the operating company.",
  "sections": [
    {"id": "cashflow", "title": "Cashflow model", "path": "sections/cashflow.md", "tokens": 420},
    {"id": "vendors", "title": "Vendor list", "path": "sections/vendors.md", "tokens": 310}
  ],
  "updated_at": "2026-12-26"
}
```

Select a pack with BM25 over the summaries, then open the entry note, then the named sections:

```python
import math
import re
from collections import Counter

_TOKEN = re.compile(r"[a-z0-9]+")


def _terms(text: str) -> list[str]:
    return _TOKEN.findall(text.lower())


class BM25:
    def __init__(self, docs: dict[str, str], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.docs = {k: _terms(v) for k, v in docs.items()}
        self.avgdl = sum(len(t) for t in self.docs.values()) / max(len(self.docs), 1)
        self.df: Counter[str] = Counter()
        for terms in self.docs.values():
            self.df.update(set(terms))

    def search(self, query: str, limit: int = 5) -> list[tuple[str, float]]:
        q = _terms(query)
        n = len(self.docs)
        scored = []
        for doc_id, terms in self.docs.items():
            tf = Counter(terms)
            score = 0.0
            for term in q:
                if term not in tf:
                    continue
                idf = math.log(1 + (n - self.df[term] + 0.5) / (self.df[term] + 0.5))
                denom = tf[term] + self.k1 * (1 - self.b + self.b * len(terms) / self.avgdl)
                score += idf * tf[term] * (self.k1 + 1) / denom
            if score > 0:
                scored.append((doc_id, round(score, 4)))
        scored.sort(key=lambda item: (-item[1], item[0]))
        return scored[:limit]
```

Promotion from staging is a checklist, not a copy: assign a tier, deduplicate by SHA-256, write
the vault note and the `local_core` entry, append the provenance edge, then mark the staged item
as promoted. Staging itself is disposable.

## Access tiers

| Tier | Where it may live | May enter a public deploy | Examples |
|---|---|---|---|
| `PUBLIC` | Vault, local indexes, public site, public repo | Yes | Published guides, starter kits |
| `INTERNAL` | Local machine and private backups | No | Runbooks, project plans, agent memory |
| `PRIVATE` | Local machine, encrypted disk, private backups | No | Chat archives, health, finance, employer history |
| `SECRET` | Pointer only, never the value | No | API keys, tokens, passwords |

- The tier is declared in note frontmatter and in `local_core` metadata. A missing tier is treated
  as `PRIVATE`.
- `SECRET` rows store a pointer such as `secret_ref: env:NAME` or `secret_ref: keychain:item`.
  Writing a secret value into a note, a memory, or an index is a rejected write.
- Moving data to a more public tier requires a human decision and a recorded reason. Moving data
  to a less public tier is automatic.
- A public build accepts `PUBLIC` datasets only. There is no override flag.

## Public deploy guard

Two gates, both fail closed. The build script runs both and refuses to publish on any non-zero
exit.

Gate 1 is build-time refusal. Every dataset that feeds the public output declares its tier. A
missing tier or any tier other than `PUBLIC` raises before a single file is copied.

```python
TIERS = {"PUBLIC", "INTERNAL", "PRIVATE", "SECRET"}


class BuildRefused(RuntimeError):
    pass


def assert_public_datasets(entries: list[dict]) -> None:
    problems = []
    for entry in entries:
        tier = entry.get("tier")
        name = entry.get("id", "?")
        if tier not in TIERS:
            problems.append(f"{name}: missing or unknown tier {tier!r}")
        elif tier != "PUBLIC":
            problems.append(f"{name}: tier {tier} cannot ship in a public deploy")
    if problems:
        raise BuildRefused("refusing public build:\n  " + "\n  ".join(problems))
```

Gate 2 is a post-build scan of the output directory. It checks JS bundles, HTML, JSON, Markdown,
and zip starter kits for four things: note bodies (12-word shingles fingerprinted from the
private vault), private folder segments, email addresses, and token patterns. Any finding exits 1.
Any scan error exits 2 and also blocks the deploy.

```python
def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("usage: deploy_guard.py <vault-root> <public-output-dir>", file=sys.stderr)
        return 2
    try:
        vault_root, output_dir = Path(argv[1]), Path(argv[2])
        fingerprints = note_fingerprints(vault_root)
        findings = scan_output(output_dir, fingerprints)
    except Exception as exc:  # fail closed: a scan that cannot finish is a failed scan
        print(f"scan error, refusing deploy: {exc}", file=sys.stderr)
        return 2
    if findings:
        for item in findings:
            print(f"FINDING {item}")
        return 1
    print("clean")
    return 0
```

The full scanner, including zip and nested zip handling, is in
[`references/public-deploy-guard.md`](references/public-deploy-guard.md).

## Loopback-only private cockpit

A private cockpit (search, review, approve) binds `127.0.0.1` only. It never binds `0.0.0.0`, never
sets CORS headers, and never trusts a request without a per-launch token.

- Bind `127.0.0.1` on an OS-assigned port. Print the URL with the token on launch.
- Reject any request whose `Host` header is not `127.0.0.1:<port>` or `localhost:<port>`.
- Reject state-changing requests whose `Origin` header does not match the bound origin.
- Exchange the token once at `POST /session?t=<token>` for a cookie set with
  `HttpOnly; SameSite=Strict; Path=/`. Compare tokens in constant time.
- Send `Cache-Control: no-store` on every response.

```js
import http from "node:http";
import crypto from "node:crypto";

const HOST = "127.0.0.1";
const TOKEN = crypto.randomBytes(32).toString("base64url");
const COOKIE = "cockpit_session";
let boundPort = 0;
let tokenUsed = false;

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function hostAllowed(host) {
  return host === `${HOST}:${boundPort}` || host === `localhost:${boundPort}`;
}

function originAllowed(origin) {
  return origin === `http://${HOST}:${boundPort}` || origin === `http://localhost:${boundPort}`;
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (!hostAllowed(req.headers.host)) return send(res, 403, "forbidden host");
  const url = new URL(req.url, `http://${HOST}:${boundPort}`);

  if (url.pathname === "/session" && req.method === "POST") {
    if (req.headers.origin && !originAllowed(req.headers.origin)) return send(res, 403, "forbidden origin");
    if (tokenUsed) return send(res, 403, "token already used");
    const supplied = url.searchParams.get("t") || "";
    if (!safeEqual(supplied, TOKEN)) return send(res, 403, "forbidden");
    tokenUsed = true;
    res.writeHead(204, {
      "set-cookie": `${COOKIE}=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`,
      "cache-control": "no-store",
    });
    return res.end();
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    if (!originAllowed(req.headers.origin || "")) return send(res, 403, "forbidden origin");
  }

  const cookies = parseCookies(req.headers.cookie);
  if (!cookies[COOKIE] || !safeEqual(cookies[COOKIE], TOKEN)) return send(res, 401, "unauthorized");

  res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify({ ok: true }));
});

server.listen(0, HOST, () => {
  boundPort = server.address().port;
  console.log(`http://${HOST}:${boundPort}/session?t=${TOKEN}`);
});
```

## Operating loop

1. Capture into staging. Keep the original bytes and hash them with SHA-256.
2. Classify the tier. When unsure, choose `PRIVATE`.
3. Deduplicate by content hash. A duplicate updates edges, not blobs.
4. Promote to the vault, `local_core`, and the provenance ledger in one transaction where possible.
5. Update derived indexes. If an index update fails, log it and continue; the canonical write stands.
6. Recall through the hook with the hard timeout. Empty context is a valid result.
7. Before any public build, run gate 1 and gate 2 and require exit 0 from both.

## Failure modes and stop conditions

| Condition | Required behavior |
|---|---|
| Tier missing or unknown | Treat as `PRIVATE`; refuse public build |
| Secret value in a note or memory | Reject the write; keep the pointer only |
| Deploy scan raises | Exit 2; no deploy |
| Deploy scan finds anything | Exit 1; no deploy |
| Recall hook exceeds timeout | Return empty context; log the timeout |
| Derived index missing or corrupt | Rebuild from `local_core` or the ledger |
| Path resolves through a symlink | Reject the read or write |
| Cockpit request has wrong Host or Origin | Return 403; do not process |
| Cockpit token reused | Return 403 |

## References

- [`references/4-layer-architecture.md`](references/4-layer-architecture.md): layer contracts, MCP
  tool schemas, hook contract, edge vocabulary, pack format, backup and integrity checks.
- [`references/public-deploy-guard.md`](references/public-deploy-guard.md): full scanner, zip
  handling, fingerprinting, cockpit server, and the test matrix.

## Provenance

Last verified 2026-12-26. The SQLite schema, BM25 query, hook timeout wrapper, deploy guard, and
cockpit server were run against synthetic fixtures on Python 3.13 with SQLite 3.50 (FTS5 enabled)
and Node 24.
