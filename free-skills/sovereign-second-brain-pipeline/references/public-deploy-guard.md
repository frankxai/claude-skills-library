# Public deploy guard reference

Two gates protect a public deploy built from a private vault: a build-time refusal and a
fail-closed post-build scan. A third section covers the loopback-only cockpit server. All code
here was run against synthetic fixtures on Python 3.13 (SQLite 3.50, FTS5) and Node 24.

## Threat model

What leaks in practice when a private vault feeds a public site or starter kit:

| Leak | Where it hides | Detection |
|---|---|---|
| Note body copied into a JS bundle or JSON fixture | Minified bundles, sample data, seed files | 12-word shingle fingerprints from non-public notes |
| Private folder shipped in a zip starter kit | `private/`, `_distill/`, `chat-history/` members | Member path segments |
| Email address in a contact page or fixture | HTML, JSON, Markdown | Email regex |
| API token or private key in a config file | `.js`, `.json`, `.env` copied by mistake | Token regexes |
| Oversize or unreadable member | Zip bomb, truncated archive | Size cap and fail-closed exception |

The guard does not prove absence of every secret. It blocks the common paths and fails closed on
anything it cannot read.

## Gate 1: build-time refusal

Every dataset that feeds the public output is listed with an `id` and a `tier`. The build script
calls `assert_public_datasets` before copying anything. A missing tier, an unknown tier, or any
tier other than `PUBLIC` raises `BuildRefused`.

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

Example dataset manifest:

```json
[
  {"id": "starter-kit", "tier": "PUBLIC", "path": "content/starter"},
  {"id": "guides", "tier": "PUBLIC", "path": "content/guides"},
  {"id": "runbooks", "tier": "INTERNAL", "path": "vault/runbooks"}
]
```

The third entry makes the build fail before any file is written.

## Gate 2: fail-closed output scan

Save as `deploy_guard.py`. Run it after the build and before publish:

```
python deploy_guard.py <vault-root> <public-output-dir>
```

Exit codes:

| Code | Meaning | Deploy action |
|---|---|---|
| 0 | Clean | Publish |
| 1 | Findings printed as `FINDING <kind>:<location>` | Do not publish |
| 2 | Usage error or scan exception | Do not publish |

```python
from __future__ import annotations

import io
import re
import sys
import zipfile
from hashlib import sha256
from pathlib import Path

TIERS = {"PUBLIC", "INTERNAL", "PRIVATE", "SECRET"}
TEXT_SUFFIXES = {".js", ".mjs", ".cjs", ".html", ".htm", ".json", ".md", ".txt", ".css", ".map", ".svg", ".xml"}
PRIVATE_SEGMENTS = {"private", "vault-private", "secrets", "_distill", "chat-history", "raw-export"}
MAX_MEMBER_BYTES = 8 * 1024 * 1024
MAX_TOTAL_BYTES = 64 * 1024 * 1024
MAX_ZIP_DEPTH = 2
SHINGLE_WORDS = 12

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
TOKEN_RES = (
    re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}"),
    re.compile(r"-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)"),
    re.compile(r"-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----"),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
)
NOTE_MARKERS = (
    re.compile(r"\A---\r?\n(?:[a-z_]+:\s*.+\r?\n)+---\r?\n", re.MULTILINE),
    re.compile(r"\[\[[^\]\n]{2,80}\]\]"),
)
WORD_RE = re.compile(r"[a-z0-9]+")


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


def _strip_frontmatter(text: str) -> str:
    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end != -1:
            return text[end + 4:]
    return text


def note_fingerprints(vault_root: Path, shingle: int = SHINGLE_WORDS) -> set[str]:
    prints: set[str] = set()
    for path in vault_root.rglob("*.md"):
        body = _strip_frontmatter(path.read_text(encoding="utf-8", errors="replace"))
        words = WORD_RE.findall(body.lower())
        for i in range(len(words) - shingle + 1):
            window = " ".join(words[i:i + shingle])
            prints.add(sha256(window.encode()).hexdigest()[:16])
    return prints


def scan_text(text: str, fingerprints: set[str], shingle: int = SHINGLE_WORDS) -> list[str]:
    findings: list[str] = []
    if EMAIL_RE.search(text):
        findings.append("email")
    for pattern in TOKEN_RES:
        if pattern.search(text):
            findings.append("token")
            break
    for pattern in NOTE_MARKERS:
        if pattern.search(text):
            findings.append("note-body")
            break
    words = WORD_RE.findall(text.lower())
    for i in range(len(words) - shingle + 1):
        window = " ".join(words[i:i + shingle])
        if sha256(window.encode()).hexdigest()[:16] in fingerprints:
            findings.append("note-body")
            break
    return sorted(set(findings))


def _scan_zip(source, fingerprints: set[str], depth: int, label: str, budget: dict[str, int]) -> list[str]:
    findings: list[str] = []
    with zipfile.ZipFile(source) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            member = f"{label}!{info.filename}"
            parts = {p.lower() for p in Path(info.filename).parts}
            if parts & PRIVATE_SEGMENTS:
                findings.append(f"private-folder:{member}")
            if info.file_size > MAX_MEMBER_BYTES:
                findings.append(f"oversize-member:{member}")
                continue
            if info.file_size > budget["remaining"]:
                findings.append(f"zip-budget-exceeded:{member}")
                return findings
            budget["remaining"] -= info.file_size
            suffix = Path(info.filename).suffix.lower()
            if suffix == ".zip":
                if depth >= MAX_ZIP_DEPTH:
                    findings.append(f"zip-depth-exceeded:{member}")
                    continue
                findings.extend(_scan_zip(io.BytesIO(zf.read(info)), fingerprints, depth + 1, member, budget))
            elif suffix in TEXT_SUFFIXES:
                text = zf.read(info).decode("utf-8", errors="replace")
                findings.extend(f"{hit}:{member}" for hit in scan_text(text, fingerprints))
    return findings


def scan_output(output_dir: Path, fingerprints: set[str]) -> list[str]:
    if not output_dir.exists() or not output_dir.is_dir():
        return [f"missing-or-invalid-output-dir:{output_dir}"]
    findings: list[str] = []
    budget = {"remaining": MAX_TOTAL_BYTES}
    files_scanned = 0
    for path in sorted(output_dir.rglob("*")):
        if not path.is_file():
            continue
        files_scanned += 1
        rel = path.relative_to(output_dir).as_posix()
        if {p.lower() for p in path.relative_to(output_dir).parts} & PRIVATE_SEGMENTS:
            findings.append(f"private-folder:{rel}")
        suffix = path.suffix.lower()
        size = path.stat().st_size
        if suffix == ".zip":
            if size > budget["remaining"]:
                findings.append(f"zip-budget-exceeded:{rel}")
                return findings
            budget["remaining"] -= size
            findings.extend(_scan_zip(path, fingerprints, 0, rel, budget))
        elif suffix in TEXT_SUFFIXES:
            if size > MAX_MEMBER_BYTES:
                findings.append(f"oversize-file:{rel}")
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            findings.extend(f"{hit}:{rel}" for hit in scan_text(text, fingerprints))
    if files_scanned == 0:
        findings.append(f"empty-output-dir:{output_dir}")
    return findings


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


if __name__ == "__main__":
    sys.exit(main(sys.argv))
```

### How the fingerprint works

For every Markdown file under the vault root, strip frontmatter, lowercase, split into
alphanumeric words, and hash each sliding window of 12 words with SHA-256, keeping the first 16
hex characters. The scan does the same to every text file and zip member and reports a hit when
any window hash matches. Twelve words is long enough to avoid accidental collisions on common
phrases and short enough to catch a copied paragraph inside a minified bundle.

Tune the vault root to the non-public folders only (`vault/private`, `vault/internal`) when the
vault also holds `PUBLIC` notes, otherwise public notes trigger false positives.

### CI wiring

```yaml
- name: Public deploy guard
  run: |
    python deploy_guard.py <vault-root> dist
    if [ $? -ne 0 ]; then echo "deploy blocked"; exit 1; fi
```

Run the scan on the exact directory or zip that will be uploaded. Scanning a staging copy while
uploading a different artifact is not a gate.

### Limits and extensions

- Images with embedded text are not scanned. Add an OCR pass over `dist/**/*.{png,jpg,webp}` when
  the vault contains screenshots.
- Base64-encoded note bodies are not decoded. Add a pass that decodes long base64 runs and scans
  the result.
- Minified bundles that split a sentence across string concatenation can evade the shingle match.
  The frontmatter and wikilink markers catch most of these; a build that inlines Markdown should
  also run the scan on the pre-minified output.
- Raise `MAX_MEMBER_BYTES` only with a matching memory budget. Oversize members are reported as
  findings, not skipped silently.

## Loopback-only cockpit server

The cockpit binds `127.0.0.1` on an OS-assigned port. It prints one URL containing a per-launch
random token. The browser exchanges the token once at `GET /session?t=<token>` for an
`HttpOnly; SameSite=Strict` cookie and redirects `302` to `/`. Every request checks the `Host` header. State-changing
requests also check `Origin`. Tokens are compared in constant time over SHA-256 digests.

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

  if (url.pathname === "/session" && req.method === "GET") {
    if (req.headers.origin && !originAllowed(req.headers.origin)) return send(res, 403, "forbidden origin");
    if (tokenUsed) return send(res, 403, "token already used");
    const supplied = url.searchParams.get("t") || "";
    if (!safeEqual(supplied, TOKEN)) return send(res, 403, "forbidden");
    tokenUsed = true;
    res.writeHead(302, {
      "set-cookie": `${COOKIE}=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`,
      location: "/",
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

### Cockpit rules

- Never bind `0.0.0.0` or `::`. If a tunnel or reverse proxy is needed, terminate it separately and
  keep the cockpit on loopback.
- Never add `Access-Control-Allow-Origin`. Same-origin only.
- The token is single use. A second exchange returns 403.
- The cookie has no `Domain` attribute, so it stays on the exact host that set it.
- Log the launch URL to the terminal only. Do not write the token to a file or a log file.
- Restarting the server rotates the token and invalidates old cookies.

### Test matrix

| Request | Expected |
|---|---|
| `GET /` without cookie | 401 |
| `GET /session?t=wrong` | 403 |
| `GET /session?t=<token>` | 302 to `/` with `HttpOnly; SameSite=Strict` cookie |
| `GET /session?t=<token>` a second time | 403 |
| `GET /` with cookie | 200 |
| `GET /` with cookie and `Host: evil.example` | 403 |
| `POST /api/write` with cookie and `Origin: http://evil.example` | 403 |
| `POST /api/write` with cookie and matching `Origin` | 200 |

The deploy guard test matrix covers: build refusal on a non-`PUBLIC` tier, refusal on a missing
tier, clean output, note body inside a JS bundle, email in HTML, token in a config file, zip
starter kit with a private folder and an embedded note body, and a broken zip that raises so the
caller exits 2.
