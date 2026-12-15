#!/usr/bin/env python3
"""Generate the catalog site (docs/index.html).

A single, self-contained, zero-build HTML page. The full catalog is embedded
as JSON; search, filtering, deep links and the per-skill sheet run client-side.
It reuses the skill collection and categorisation from generate_catalog.py so
the site, the Markdown catalog and the validator never disagree.

Every number on the page is derived from the tree at generation time. The
proof ladder in particular is read from what each skill folder actually
contains, never from a hand-kept label. See docs/DESIGN.md for the system.

    python3 scripts/generate_site.py            # write docs/index.html
    python3 scripts/generate_site.py --check    # exit 1 if it would change
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from _skillmeta import read_text  # noqa: E402
from generate_catalog import CATEGORIES, categorize, collect  # noqa: E402

HERE = os.path.dirname(__file__)
REPO = os.path.normpath(os.path.join(HERE, ".."))
OUT = os.path.join(REPO, "docs", "index.html")
REPO_URL = "https://github.com/frankxai/claude-skills-library"

# The proof ladder. A level is earned by what is in the skill folder, in order.
# "Proven" needs a recorded eval run with a verdict; nothing reaches it until a
# run is committed, and the page says so rather than hiding the rung.
LEVELS = [
    ("Validated", "Frontmatter, name and structure pass the CI validator."),
    ("Structured", "Ships references/ or scripts/ loaded only on use."),
    ("Specified", "Ships an eval suite: cases that say what it must and must not do."),
    ("Proven", "Ships a recorded eval run with a pass rate."),
]

# One line per installable pack, in the README's order. A pack missing here is
# still listed (it is discovered from install.sh), only without its line.
PACK_LINES = {
    "web-excellence": "Website and web-design work goes through a live audit, motion review and real breakpoints before it is called done.",
    "agent-hygiene": "Agent files, skills and CLAUDE.md held to one bar by a linter that ratchets on every PR.",
    "estate-guard": "Denies force-push, recursive deletes and pipe-to-shell, and marks instruction-shaped fetched text as data.",
    "agent-infrastructure": "One canonical source for nine multi-agent skills, with a drift check against installed copies.",
    "risk-classifier": "Classifies every changed file against eight risk classes. Unknown fails closed.",
    "routine-contract": "A scheduled agent cannot report success while committing nothing.",
    "film-excellence": "Doctrine, dialogue tells and an eight-stage pipeline for narrative film and short-form video.",
    "stack-kits": "Stack-specific rules, hooks and skills, synced from pinned upstreams.",
    "education-editorial-community": "Four skill families and four flagship playbooks covering editorial research, voice calibration, curriculum labs, visual QA, and staged community operations.",
}


def _count_files(path: str) -> int:
    n = 0
    for _root, _dirs, files in os.walk(path):
        n += sum(1 for f in files if not f.startswith("."))
    return n


RUN_RECORD = "aggregate-result.json"


def has_recorded_run(results_dir: str) -> bool:
    """A results/ folder counts only if it holds a run record with a pass rate.

    An empty folder or a stray file would otherwise raise a skill to Proven,
    and check_counts.py would certify the count because it reuses this rule.
    """
    for root, _dirs, files in os.walk(results_dir):
        if RUN_RECORD not in files:
            continue
        try:
            with open(os.path.join(root, RUN_RECORD), encoding="utf-8") as fh:
                record = json.load(fh)
        except (OSError, ValueError):
            continue
        aggregates = record.get("aggregates") if isinstance(record, dict) else None
        rate = aggregates.get("overallPassRate") if isinstance(aggregates, dict) else None
        if isinstance(rate, (int, float)) and not isinstance(rate, bool):
            return True
    return False


def proof_of(skill_dir: str) -> dict:
    abs_dir = os.path.join(REPO, skill_dir)
    evals_dir = os.path.join(abs_dir, "evals")
    cases = 0
    if os.path.isdir(evals_dir):
        for _root, _dirs, files in os.walk(evals_dir):
            cases += sum(1 for f in files if f == "case.yaml")
    refs = os.path.isdir(os.path.join(abs_dir, "references"))
    scripts = os.path.isdir(os.path.join(abs_dir, "scripts"))
    results = has_recorded_run(os.path.join(abs_dir, "results"))
    # Each rung needs the one below it. The page and check_counts.py count a
    # rung as "skills at or above it", so skipping a rung would inflate it.
    level = 1
    if refs or scripts:
        level = 2
    if level == 2 and cases:
        level = 3
    if level == 3 and results:
        level = 4
    body = read_text(os.path.join(abs_dir, "SKILL.md"))
    return {
        "level": level,
        "cases": cases,
        "refs": _count_files(os.path.join(abs_dir, "references")) if refs else 0,
        "scripts": scripts,
        "lines": len(body.splitlines()),
    }


def build_data() -> list[dict]:
    rows = []
    for name, (rel, desc) in sorted(collect().items()):
        path = rel.replace("/SKILL.md", "")
        rows.append({
            "name": name,
            "desc": " ".join(desc.split()),
            "cat": categorize(name),
            "url": f"{REPO_URL}/blob/main/{rel}",
            "path": path,
            **proof_of(path),
        })
    return rows


def build_packs() -> list[dict]:
    packs_dir = os.path.join(REPO, "packs")
    names = sorted(
        d for d in os.listdir(packs_dir)
        if os.path.isfile(os.path.join(packs_dir, d, "install.sh"))
    )
    order = list(PACK_LINES)
    names.sort(key=lambda n: (order.index(n) if n in order else len(order), n))
    return [{"name": n, "line": PACK_LINES.get(n, ""),
             "url": f"{REPO_URL}/tree/main/packs/{n}"} for n in names]


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Claude Skills Library</title>
<meta name="description" content="__N__ open Agent Skills and __P__ enforcement packs. Every skill is validated in CI and states how far it has been proven.">
<meta name="color-scheme" content="dark light">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%230c0c0d'/%3E%3Cpath d='M9 22V10m7 12V14m7 8v-4' stroke='%23d8bd88' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E">
<style>
/* Tokens. The full system is documented in docs/DESIGN.md. */
:root{
  --bg:#0c0c0d; --bg-2:#101012; --surface:#141416; --raise:#1a1a1d;
  --line:rgba(237,233,224,.08); --line-2:rgba(237,233,224,.14);
  --text:#ede9e0; --text-2:#b9b4aa; --muted:#7f7b73;
  --accent:#d8bd88; --accent-ink:#1a150b; --accent-soft:rgba(216,189,136,.12);
  --glass:rgba(20,20,22,.62); --glass-edge:rgba(255,255,255,.06);
  --shadow:0 1px 0 rgba(255,255,255,.04) inset, 0 24px 60px -24px rgba(0,0,0,.6);
  --serif:"Instrument Serif",ui-serif,Georgia,serif;
  --sans:"Geist",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"Geist Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
  --r-sm:8px; --r:14px; --r-lg:22px;
  --ease:cubic-bezier(.2,.7,.1,1);
}
:root[data-theme="light"]{
  --bg:#f5f2ec; --bg-2:#efebe3; --surface:#fbfaf7; --raise:#ffffff;
  --line:rgba(22,20,16,.09); --line-2:rgba(22,20,16,.16);
  --text:#17150f; --text-2:#4a463e; --muted:#7c776c;
  --accent:#8a6a2f; --accent-ink:#fbf7ee; --accent-soft:rgba(138,106,47,.10);
  --glass:rgba(251,250,247,.7); --glass-edge:rgba(255,255,255,.7);
  --shadow:0 1px 0 rgba(255,255,255,.8) inset, 0 24px 60px -30px rgba(40,30,10,.25);
}
@media (prefers-color-scheme: light){
  :root:not([data-theme="dark"]){
    --bg:#f5f2ec; --bg-2:#efebe3; --surface:#fbfaf7; --raise:#ffffff;
    --line:rgba(22,20,16,.09); --line-2:rgba(22,20,16,.16);
    --text:#17150f; --text-2:#4a463e; --muted:#7c776c;
    --accent:#8a6a2f; --accent-ink:#fbf7ee; --accent-soft:rgba(138,106,47,.10);
    --glass:rgba(251,250,247,.7); --glass-edge:rgba(255,255,255,.7);
    --shadow:0 1px 0 rgba(255,255,255,.8) inset, 0 24px 60px -30px rgba(40,30,10,.25);
  }
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 var(--sans);
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;
  background:radial-gradient(900px 520px at 78% -8%,var(--accent-soft),transparent 70%),
             radial-gradient(700px 420px at 0% 0%,rgba(127,123,115,.07),transparent 70%)}
a{color:inherit;text-decoration:none}
a:focus-visible,button:focus-visible,input:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.mono{font-family:var(--mono)}

/* Top bar */
.top{position:sticky;top:0;z-index:20;border-bottom:1px solid transparent;transition:border-color .3s var(--ease),background .3s var(--ease)}
.top.scrolled{background:var(--glass);border-bottom-color:var(--line);backdrop-filter:blur(20px) saturate(140%);-webkit-backdrop-filter:blur(20px) saturate(140%)}
.top .wrap{display:flex;align-items:center;gap:20px;height:60px}
.brand{display:flex;align-items:center;gap:10px;font-weight:500;letter-spacing:-.01em}
.brand svg{flex:none}
.nav{display:flex;gap:4px;margin-left:auto}
.nav a{color:var(--text-2);font-size:14px;padding:6px 10px;border-radius:8px;transition:color .2s,background .2s}
.nav a:hover{color:var(--text);background:var(--line)}
.icon-btn{appearance:none;border:1px solid var(--line);background:transparent;color:var(--text-2);width:34px;height:34px;border-radius:10px;display:grid;place-items:center;cursor:pointer;transition:color .2s,border-color .2s}
.icon-btn:hover{color:var(--text);border-color:var(--line-2)}

/* Hero */
.hero{padding:88px 0 56px;display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:56px;align-items:center}
.hero-copy{min-width:0}
.specimen{position:relative;height:404px}
.specimen .ghost,.specimen .card{position:absolute;inset:0;border-radius:var(--r-lg);border:1px solid var(--line)}
.specimen .ghost{background:var(--surface);opacity:.5}
.specimen .g1{transform:translate(18px,-18px) rotate(3deg)}
.specimen .g2{transform:translate(9px,-9px) rotate(1.5deg);opacity:.75}
.specimen .card{background:var(--glass);border-color:var(--glass-edge);box-shadow:var(--shadow);backdrop-filter:blur(24px) saturate(150%);-webkit-backdrop-filter:blur(24px) saturate(150%);padding:24px;display:flex;flex-direction:column;cursor:pointer;transition:transform .5s var(--ease)}
.specimen .card:hover{transform:translateY(-4px)}
.specimen .lbl{display:flex;justify-content:space-between;color:var(--muted);font-size:12.5px}
.specimen .sn{font:500 19px var(--mono);letter-spacing:-.02em;margin:18px 0 8px}
.specimen .sd{color:var(--text-2);font-size:13.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0 0 18px}
.specimen .steps{margin:0 0 auto}
.specimen .steps li{padding:9px 14px;font-size:13px}
.specimen .foot{display:flex;justify-content:space-between;align-items:center;margin-top:16px;color:var(--muted);font-size:12.5px}
.specimen .foot b{color:var(--text);font:500 13px var(--mono)}
.eyebrow{display:inline-flex;align-items:center;gap:10px;color:var(--text-2);font-size:13px;border:1px solid var(--line);border-radius:999px;padding:5px 12px 5px 8px;background:var(--surface)}
.eyebrow i{width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px var(--accent-soft)}
h1{font-family:var(--serif);font-weight:400;font-size:clamp(44px,7.4vw,88px);line-height:.98;letter-spacing:-.02em;margin:26px 0 22px;max-width:14ch}
h1 em{font-style:italic;color:var(--accent)}
.lede{font-size:clamp(16px,1.7vw,19px);color:var(--text-2);max-width:58ch;margin:0 0 36px}

/* Install */
.install{max-width:720px;border:1px solid var(--line);border-radius:var(--r-lg);background:var(--surface);box-shadow:var(--shadow);overflow:hidden}
.tabs{display:flex;gap:2px;padding:6px;border-bottom:1px solid var(--line);background:var(--bg-2)}
.tab{appearance:none;border:0;background:transparent;color:var(--muted);font:500 13px var(--sans);padding:8px 12px;border-radius:10px;cursor:pointer;transition:color .2s,background .2s}
.tab[aria-selected="true"]{color:var(--text);background:var(--raise);box-shadow:0 0 0 1px var(--line)}
.code{position:relative;padding:18px 64px 18px 20px}
.code pre{margin:0;font:13.5px/1.75 var(--mono);color:var(--text);white-space:pre;overflow-x:auto;padding-bottom:4px}
.code pre .c{color:var(--muted)}
.copy{position:absolute;top:12px;right:12px}
.note{color:var(--muted);font-size:13px;padding:0 20px 16px;margin:-6px 0 0}

/* Ledger */
section{padding:56px 0}
.sec-head{display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:28px;flex-wrap:wrap}
h2{font-family:var(--serif);font-weight:400;font-size:clamp(30px,3.6vw,42px);line-height:1.05;letter-spacing:-.015em;margin:0}
.sec-head p{color:var(--text-2);margin:8px 0 0;max-width:56ch}
.ladder{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;background:var(--surface)}
.rung{padding:22px 22px 20px;border-right:1px solid var(--line);position:relative;cursor:pointer;transition:background .2s}
.rung:last-child{border-right:0}
.rung:hover{background:var(--raise)}
.rung[aria-pressed="true"]{background:var(--accent-soft)}
.rung .k{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-2)}
.rung .n{font-family:var(--serif);font-size:52px;line-height:1;margin:14px 0 10px;letter-spacing:-.02em}
.rung .d{font-size:13px;color:var(--muted);line-height:1.5}
.rung .bar{position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--line)}
.rung .bar b{display:block;height:100%;background:var(--accent);transform-origin:left;transition:transform .8s var(--ease)}
.rung.empty .n{color:var(--muted)}
.ticks{display:inline-flex;gap:3px}
.ticks i{width:10px;height:4px;border-radius:2px;background:var(--line-2)}
.ticks i.on{background:var(--accent)}

/* Catalog controls: the one glass surface */
.controls{position:sticky;top:60px;z-index:10;margin:0 -12px 18px;padding:12px;border-radius:var(--r-lg);
  background:var(--glass);border:1px solid var(--glass-edge);box-shadow:var(--shadow);
  backdrop-filter:blur(22px) saturate(150%);-webkit-backdrop-filter:blur(22px) saturate(150%)}
.search{position:relative}
.search svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--muted)}
#q{width:100%;height:46px;padding:0 64px 0 42px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--text);font:15px var(--sans);outline:none;transition:border-color .2s}
#q:focus{border-color:var(--line-2)}
#q::placeholder{color:var(--muted)}
.kbd{position:absolute;right:12px;top:50%;transform:translateY(-50%);font:12px var(--mono);color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:1px 7px}
.chips{display:flex;gap:6px;overflow-x:auto;padding-top:10px;scrollbar-width:none}
.chips::-webkit-scrollbar{display:none}
.chip{appearance:none;flex:none;border:1px solid var(--line);background:transparent;color:var(--text-2);font:13px var(--sans);padding:6px 12px;border-radius:999px;cursor:pointer;transition:all .2s}
.chip:hover{color:var(--text);border-color:var(--line-2)}
.chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
.chip .ct{opacity:.55;margin-left:6px;font-family:var(--mono);font-size:11.5px}
.meta{display:flex;justify-content:space-between;color:var(--muted);font-size:13px;margin:0 2px 10px}
.meta button{appearance:none;border:0;background:none;color:var(--text-2);font:inherit;cursor:pointer;padding:0}
.meta button:hover{color:var(--text)}

.list{border-top:1px solid var(--line)}
.row{display:grid;grid-template-columns:minmax(0,1fr) 190px 92px;gap:24px;align-items:baseline;padding:18px 4px;border-bottom:1px solid var(--line);cursor:pointer;transition:background .2s}
.row:hover{background:linear-gradient(90deg,transparent,var(--accent-soft) 40%,transparent)}
.row .nm{font:500 14.5px var(--mono);letter-spacing:-.01em}
.row .ds{color:var(--text-2);font-size:14px;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.row .ct{color:var(--muted);font-size:13px}
.row .pf{justify-self:end;text-align:right}
.row .pf small{display:block;color:var(--muted);font-size:11.5px;margin-top:6px}
.empty-state{padding:56px 0;text-align:center;color:var(--muted)}

/* Packs */
.packs{display:grid;grid-template-columns:repeat(2,1fr);gap:1px;background:var(--line);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden}
.pack{background:var(--surface);padding:22px 24px;transition:background .2s}
.pack:hover{background:var(--raise)}
.pack .nm{font:500 14px var(--mono);display:flex;justify-content:space-between}
.pack .nm span{color:var(--muted);transition:transform .2s var(--ease)}
.pack:hover .nm span{transform:translateX(3px);color:var(--accent)}
.pack p{margin:8px 0 0;color:var(--text-2);font-size:14px}

/* Sheet */
dialog{border:0;padding:0;background:transparent;color:var(--text);max-width:none;max-height:none;width:100%;height:100%;margin:0}
dialog::backdrop{background:rgba(0,0,0,.42);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.sheet{position:absolute;top:12px;right:12px;bottom:12px;width:min(560px,calc(100% - 24px));overflow:auto;
  background:var(--glass);border:1px solid var(--glass-edge);border-radius:var(--r-lg);box-shadow:var(--shadow);
  backdrop-filter:blur(28px) saturate(150%);-webkit-backdrop-filter:blur(28px) saturate(150%);
  padding:28px;animation:in .38s var(--ease)}
@keyframes in{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
.sheet header{display:flex;justify-content:space-between;align-items:start;gap:16px}
.sheet .cat{color:var(--muted);font-size:13px}
.sheet h3{font:500 22px var(--mono);letter-spacing:-.02em;margin:6px 0 14px;word-break:break-word}
.sheet .desc{color:var(--text-2);margin:0 0 26px}
.steps{list-style:none;margin:0 0 26px;padding:0;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.steps li{display:grid;grid-template-columns:22px 1fr;gap:12px;padding:13px 16px;border-bottom:1px solid var(--line);font-size:14px}
.steps li:last-child{border-bottom:0}
.steps .dot{width:14px;height:14px;border-radius:50%;border:1.5px solid var(--line-2);margin-top:3px}
.steps li.on .dot{background:var(--accent);border-color:var(--accent);box-shadow:0 0 0 4px var(--accent-soft)}
.steps li:not(.on){color:var(--muted)}
.steps b{font-weight:500;color:var(--text)}
.steps li:not(.on) b{color:var(--muted)}
.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:var(--line);border:1px solid var(--line);border-radius:var(--r);overflow:hidden;margin-bottom:26px}
.facts div{background:var(--surface);padding:12px 14px}
.facts span{display:block;color:var(--muted);font-size:12px}
.facts b{font:500 18px var(--mono)}
.sheet h4{font-weight:500;font-size:13px;color:var(--text-2);margin:0 0 8px}
.sheet .install{max-width:none;margin-bottom:22px;box-shadow:none}
.links{display:flex;gap:10px;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line-2);font-size:14px;color:var(--text);transition:all .2s}
.btn:hover{border-color:var(--text)}
.btn.primary{background:var(--text);color:var(--bg);border-color:var(--text)}
.btn.primary:hover{opacity:.9}

footer{padding:56px 0 72px;color:var(--muted);font-size:13px;border-top:1px solid var(--line);margin-top:40px}
footer .wrap{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap}
footer a{color:var(--text-2)} footer a:hover{color:var(--text)}

.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;background:var(--text);color:var(--bg);font-size:13px;padding:8px 14px;border-radius:999px;transition:all .3s var(--ease);pointer-events:none;z-index:50}
.toast.show{opacity:1;transform:translate(-50%,0)}

@media (max-width:1000px){
  .hero{grid-template-columns:1fr}
  .specimen{display:none}
}
@media (max-width:820px){
  .nav{display:none}
  #theme{margin-left:auto}
  .hero{padding:56px 0 40px}
  .ladder{grid-template-columns:repeat(2,1fr)}
  .rung:nth-child(2){border-right:0}
  .rung:nth-child(-n+2){border-bottom:1px solid var(--line)}
  .row{grid-template-columns:minmax(0,1fr) auto;gap:12px}
  .row .ct{display:none}
  .packs{grid-template-columns:1fr}
  .controls{margin:0 -8px 16px;top:60px}
  .kbd{display:none}
}
@media (max-width:480px){
  .wrap{padding:0 16px}
  .rung{padding:18px 16px}
  .rung .n{font-size:40px}
  .facts{grid-template-columns:1fr 1fr 1fr}
  .sheet{padding:22px}
}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
</style>
</head>
<body>
<div class="top" id="top">
  <div class="wrap">
    <a class="brand" href="#">
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="var(--text)"/><path d="M9 22V10m7 12V14m7 8v-4" stroke="var(--bg)" stroke-width="2.4" stroke-linecap="round"/></svg>
      Claude Skills Library
    </a>
    <nav class="nav" aria-label="Sections">
      <a href="#proof">Proof</a><a href="#catalog">Catalog</a><a href="#packs">Packs</a>
      <a href="__REPO__">GitHub</a>
    </nav>
    <button class="icon-btn" id="theme" aria-label="Toggle colour theme" title="Toggle theme">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>
    </button>
  </div>
</div>

<main>
<div class="wrap">
  <header class="hero">
    <div class="hero-copy">
    <span class="eyebrow"><i></i>__N__ Agent Skills · __P__ enforcement packs · MIT</span>
    <h1>A skills library that <em>shows its work.</em></h1>
    <p class="lede">Every skill is validated in CI, every count on this page is read from the tree, and each skill states how far it has been proven. Install all of it, one lane, or one folder.</p>

    <div class="install" id="install">
      <div class="tabs" role="tablist" aria-label="Install method">
        <button class="tab" role="tab" aria-selected="true" data-k="plugin">Claude Code</button>
        <button class="tab" role="tab" aria-selected="false" data-k="npx">skills.sh</button>
        <button class="tab" role="tab" aria-selected="false" data-k="clone">Clone</button>
      </div>
      <div class="code">
        <pre id="cmd"></pre>
        <button class="icon-btn copy" data-copy="cmd" aria-label="Copy command">__COPYICON__</button>
      </div>
      <p class="note" id="cmd-note"></p>
    </div>
    </div>
    <div class="specimen" aria-label="A specimen skill">
      <div class="ghost g1"></div><div class="ghost g2"></div>
      <div class="card" id="specimen" role="button" tabindex="0"></div>
    </div>
  </header>

  <section id="proof" aria-labelledby="proof-h">
    <div class="sec-head">
      <div>
        <h2 id="proof-h">The proof ladder</h2>
        <p>Four rungs, earned in order from what a skill folder actually contains. Select a rung to filter the catalog to it.</p>
      </div>
    </div>
    <div class="ladder" id="ladder"></div>
  </section>

  <section id="catalog" aria-labelledby="catalog-h">
    <div class="sec-head">
      <div>
        <h2 id="catalog-h">Catalog</h2>
        <p>Open any skill for its proof, its size and the one command that installs it alone.</p>
      </div>
    </div>
    <div class="controls">
      <div class="search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="q" type="search" placeholder="Search __N__ skills" autocomplete="off" spellcheck="false" aria-label="Search skills">
        <span class="kbd">/</span>
      </div>
      <div class="chips" id="chips" role="group" aria-label="Category"></div>
    </div>
    <div class="meta"><span id="count" aria-live="polite"></span><button id="clear" hidden>Clear filters</button></div>
    <div class="list" id="list"></div>
  </section>

  <section id="packs" aria-labelledby="packs-h">
    <div class="sec-head">
      <div>
        <h2 id="packs-h">Packs make it the default</h2>
        <p>A skill loads when the task matches its description. A pack adds the hook, check or CI step that turns that suggestion into a gate.</p>
      </div>
    </div>
    <div class="packs" id="packlist"></div>
  </section>
</div>
</main>

<footer>
  <div class="wrap">
    <span>Built on the open <a href="https://agentskills.io">Agent Skills</a> format. Independent and MIT licensed; skills under <span class="mono">anthropic/</span> keep their upstream terms.</span>
    <span><a href="__REPO__/blob/main/docs/CATALOG.md">Markdown catalog</a> · <a href="__REPO__/blob/main/docs/DESIGN.md">Design system</a> · <a href="__REPO__/blob/main/CONTRIBUTING.md">Contribute</a></span>
  </div>
</footer>

<dialog id="sheet" aria-labelledby="s-name"><div class="sheet" id="sheet-body"></div></dialog>
<div class="toast" id="toast" role="status">Copied</div>

<script id="data" type="application/json">__DATA__</script>
<script>
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const SKILLS = D.skills, LEVELS = D.levels, CATS = D.cats, REPO = D.repo;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const COPY = document.querySelector('.copy').innerHTML;
  const state = { q: '', cat: 'All', level: 0 };

  /* Theme */
  const root = document.documentElement;
  try { const t = localStorage.getItem('csl-theme'); if (t) root.dataset.theme = t; } catch (e) {}
  $('#theme').onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('csl-theme', root.dataset.theme); } catch (e) {}
  };
  const top = $('#top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 8), { passive: true });

  /* Install */
  const CMDS = {
    plugin: ['<span class="c"># inside Claude Code</span>\n/plugin marketplace add frankxai/claude-skills-library\n/plugin install claude-skills-library@claude-skills-library',
             'Auto-updating. Skills are discovered from their descriptions; nothing loads until one fires.'],
    npx: ['npx skills add frankxai/claude-skills-library',
          'Installs the top-level skills. The nested anthropic/, creative/ and technical/ skills come with the plugin or a clone.'],
    clone: ['git clone https://github.com/frankxai/claude-skills-library.git\nmkdir -p ~/.claude/skills\ncp -r claude-skills-library/free-skills/mcp-architecture ~/.claude/skills/',
            'Copy the folder that directly contains SKILL.md, then restart your agent.']
  };
  const setCmd = k => {
    $('#cmd').innerHTML = CMDS[k][0]; $('#cmd-note').textContent = CMDS[k][1];
    document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.k === k));
  };
  document.querySelectorAll('.tab').forEach(t => t.onclick = () => setCmd(t.dataset.k));
  setCmd('plugin');

  const toast = $('#toast');
  const copyText = txt => {
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => {
      toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 1400);
    }).catch(() => {});
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const el = document.getElementById(b.dataset.copy);
    copyText(el.textContent.split('\n').filter(l => !l.startsWith('#')).join('\n'));
  });

  /* Ladder */
  const ticks = l => '<span class="ticks" aria-hidden="true">' + [1,2,3,4].map(i => '<i class="' + (i <= l ? 'on' : '') + '"></i>').join('') + '</span>';
  const atLeast = l => SKILLS.filter(s => s.level >= l).length;
  $('#ladder').innerHTML = LEVELS.map((lv, i) => {
    const n = atLeast(i + 1);
    return '<div class="rung' + (n ? '' : ' empty') + '" role="button" tabindex="0" aria-pressed="false" data-l="' + (i + 1) + '">' +
      '<div class="k">' + ticks(i + 1) + esc(lv[0]) + '</div>' +
      '<div class="n">' + n + '</div>' +
      '<div class="d">' + esc(n ? lv[1] : lv[1] + ' None yet; the first recorded runs are next.') + '</div>' +
      '<div class="bar"><b style="transform:scaleX(' + (n / SKILLS.length) + ')"></b></div></div>';
  }).join('');
  const rungs = [...document.querySelectorAll('.rung')];
  rungs.forEach(r => {
    const go = () => { state.level = state.level === +r.dataset.l ? 0 : +r.dataset.l; render(); document.getElementById('catalog').scrollIntoView(); };
    r.onclick = go; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });

  /* Chips */
  const counts = {}; SKILLS.forEach(s => counts[s.cat] = (counts[s.cat] || 0) + 1);
  $('#chips').innerHTML = ['All', ...CATS].map(c =>
    '<button class="chip" aria-pressed="' + (c === 'All') + '" data-c="' + esc(c) + '">' + esc(c) +
    '<span class="ct">' + (c === 'All' ? SKILLS.length : counts[c]) + '</span></button>').join('');
  $('#chips').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return; state.cat = b.dataset.c; render();
  });

  /* List */
  const list = $('#list');
  function render() {
    const q = state.q.trim().toLowerCase();
    const rows = SKILLS.filter(s => (state.cat === 'All' || s.cat === state.cat) && s.level >= (state.level || 0) &&
      (!q || s.name.includes(q) || s.desc.toLowerCase().includes(q) || s.cat.toLowerCase().includes(q)));
    document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.c === state.cat));
    rungs.forEach(r => r.setAttribute('aria-pressed', +r.dataset.l === state.level));
    const lvl = state.level ? ' at ' + LEVELS[state.level - 1][0].toLowerCase() + ' or above' : '';
    $('#count').textContent = rows.length + (rows.length === 1 ? ' skill' : ' skills') + lvl;
    $('#clear').hidden = !(state.q || state.cat !== 'All' || state.level);
    list.innerHTML = rows.map(s =>
      '<div class="row" role="button" tabindex="0" data-n="' + esc(s.name) + '">' +
        '<div><div class="nm">' + esc(s.name) + '</div><div class="ds">' + esc(s.desc) + '</div></div>' +
        '<div class="ct">' + esc(s.cat) + '</div>' +
        '<div class="pf">' + ticks(s.level) + '<small>' + esc(LEVELS[s.level - 1][0]) + '</small></div>' +
      '</div>').join('') || '<div class="empty-state">No skill matches. Try fewer words, or clear the filters.</div>';
  }
  list.addEventListener('click', e => { const r = e.target.closest('.row'); if (r) open(r.dataset.n); });
  list.addEventListener('keydown', e => { const r = e.target.closest('.row'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(r.dataset.n); } });
  $('#q').addEventListener('input', e => { state.q = e.target.value; render(); });
  $('#clear').onclick = () => { state.q = ''; state.cat = 'All'; state.level = 0; $('#q').value = ''; render(); };
  addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && !sheet.open) { e.preventDefault(); $('#q').focus(); }
  });

  /* Sheet */
  const sheet = $('#sheet'), body = $('#sheet-body');
  function open(name) {
    const s = SKILLS.find(x => x.name === name); if (!s) return;
    // A fresh temp folder each run: a fixed path makes the second clone fail and the copy reuse a stale checkout.
    const cmd = 'd=$(mktemp -d) && git clone --depth 1 ' + REPO + '.git "$d" \\\n  && mkdir -p ~/.claude/skills && cp -r "$d/' + s.path + '" ~/.claude/skills/';
    body.innerHTML =
      '<header><div><div class="cat">' + esc(s.cat) + '</div><h3 id="s-name">' + esc(s.name) + '</h3></div>' +
      '<button class="icon-btn" id="s-close" aria-label="Close">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>' +
      '<p class="desc">' + esc(s.desc) + '</p>' +
      '<h4>Proof</h4><ol class="steps">' + LEVELS.map((lv, i) =>
        '<li class="' + (i < s.level ? 'on' : '') + '"><span class="dot"></span><span><b>' + esc(lv[0]) + '</b> · ' + esc(lv[1]) + '</span></li>').join('') + '</ol>' +
      '<div class="facts"><div><span>Eval cases</span><b>' + s.cases + '</b></div><div><span>Reference files</span><b>' + s.refs + '</b></div><div><span>Body lines</span><b>' + s.lines + '</b></div></div>' +
      '<h4>Install this skill alone</h4><div class="install"><div class="code"><pre id="s-cmd">' + esc(cmd) + '</pre>' +
      '<button class="icon-btn copy" data-copy="s-cmd" aria-label="Copy command">' + COPY + '</button></div></div>' +
      '<div class="links"><a class="btn primary" href="' + esc(s.url) + '">Read SKILL.md</a>' +
      '<a class="btn" href="' + esc(REPO + '/tree/main/' + s.path) + '">Browse folder</a>' +
      (s.cases ? '<a class="btn" href="' + esc(REPO + '/tree/main/' + s.path + '/evals') + '">Eval suite</a>' : '') + '</div>';
    $('#s-close').onclick = () => sheet.close();
    if (!sheet.open) sheet.showModal();
    history.replaceState(null, '', '#skill=' + encodeURIComponent(s.name));
  }
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));

  /* Specimen: the most thoroughly specified skill, read from the data */
  const spec = SKILLS.slice().sort((a, b) => b.level - a.level || b.cases - a.cases || a.name.localeCompare(b.name))[0];
  const sp = $('#specimen');
  sp.innerHTML = '<div class="lbl"><span>Specimen</span><span>' + esc(spec.cat) + '</span></div>' +
    '<div class="sn">' + esc(spec.name) + '</div><p class="sd">' + esc(spec.desc) + '</p>' +
    '<ol class="steps">' + LEVELS.map((lv, i) => '<li class="' + (i < spec.level ? 'on' : '') + '"><span class="dot"></span><span><b>' + esc(lv[0]) + '</b></span></li>').join('') + '</ol>' +
    '<div class="foot"><span><b>' + spec.cases + '</b> eval cases · <b>' + spec.lines + '</b> lines</span><span>Open →</span></div>';
  sp.onclick = () => open(spec.name);
  sp.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(spec.name); } };

  /* Packs */
  $('#packlist').innerHTML = D.packs.map(p =>
    '<a class="pack" href="' + esc(p.url) + '"><div class="nm">' + esc(p.name) + '<span>→</span></div>' +
    (p.line ? '<p>' + esc(p.line) + '</p>' : '') + '</a>').join('');

  render();
  const fromHash = () => { const m = location.hash.match(/^#skill=(.+)$/); if (m) open(decodeURIComponent(m[1])); };
  addEventListener('hashchange', fromHash); fromHash();
})();
</script>
</body>
</html>
"""

COPY_ICON = ('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
             'stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2.5"/>'
             '<path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>')


def render_page() -> tuple[str, int, int]:
    data = build_data()
    packs = build_packs()
    cats = [c[0] for c in CATEGORIES if any(r["cat"] == c[0] for r in data)]
    if any(r["cat"] == "Other" for r in data):
        cats.append("Other")
    # Safe inside <script>: only `<` needs neutralising so the JSON cannot
    # break out via `</script>`.
    payload = json.dumps({
        "skills": data, "levels": LEVELS, "cats": cats,
        "packs": packs, "repo": REPO_URL,
    }, separators=(",", ":")).replace("<", "\\u003c")
    page = (PAGE.replace("__DATA__", payload)
                .replace("__COPYICON__", COPY_ICON)
                .replace("__REPO__", REPO_URL)
                .replace("__N__", str(len(data)))
                .replace("__P__", str(len(packs))))
    return page, len(data), len(cats)


def main() -> int:
    page, n, ncats = render_page()
    if "--check" in sys.argv:
        current = read_text(OUT) if os.path.exists(OUT) else ""
        if current != page:
            print("DRIFT: docs/index.html is out of date. "
                  "Run scripts/generate_site.py.")
            return 1
        print(f"OK: docs/index.html is up to date ({n} skills, {ncats} categories).")
        return 0
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(page)
    print(f"Wrote {os.path.relpath(OUT, REPO)} ({n} skills, {ncats} categories).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
