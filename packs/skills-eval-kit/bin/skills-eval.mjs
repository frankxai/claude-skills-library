#!/usr/bin/env node
// skills-eval-kit: static checks for a folder of Claude Code / Agent Skills.
//
// Usage: node skills-eval.mjs [path] [options]
//
//   path                 folder to scan for SKILL.md files (default: .)
//   --out-dir <dir>      where reports go (default: current directory)
//   --json <file>        JSON report path   (default: <out-dir>/skills-eval-report.json)
//   --html <file>        HTML report path   (default: <out-dir>/skills-eval-report.html)
//   --no-json, --no-html skip that report
//   --ignore <path>      skip a folder (repeatable)
//   --label <text>       name shown for the scanned root (default: its folder name)
//   --overlap <0..1>     trigger-overlap threshold (default: 0.5)
//   --fail-on <level>    error | warn | never (default: error)
//   --limit <n>          rows in the terminal table (default: 40)
//   --no-timestamp       omit generatedAt (reproducible reports)
//   --no-color           plain terminal output
//   -h, --help           this text
//
// Exit codes: 0 clean at the --fail-on level, 1 findings at that level, 2 usage error.
// Nothing leaves the machine: no network, no model calls.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../lib/scan.mjs';
import { renderHtml, renderTable } from '../lib/render.mjs';

export function parseArgs(argv) {
  const o = { root: '.', outDir: '.', json: undefined, html: undefined, ignore: [], failOn: 'error', overlap: 0.5, limit: 40, color: process.stdout.isTTY && !process.env.NO_COLOR, timestamp: true };
  const need = (i, k) => { if (i >= argv.length) throw new Error(`${k} needs a value`); return argv[i]; };
  let rootSet = false;
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '-h' || k === '--help') o.help = true;
    else if (k === '--out-dir') o.outDir = need(++i, k);
    else if (k === '--json') o.json = need(++i, k);
    else if (k === '--html') o.html = need(++i, k);
    else if (k === '--no-json') o.json = false;
    else if (k === '--no-html') o.html = false;
    else if (k === '--ignore') o.ignore.push(need(++i, k));
    else if (k === '--label') o.label = need(++i, k);
    else if (k === '--overlap') { o.overlap = Number(need(++i, k)); if (!(o.overlap > 0 && o.overlap <= 1)) throw new Error('--overlap must be in (0, 1]'); }
    else if (k === '--fail-on') { o.failOn = need(++i, k); if (!['error', 'warn', 'never'].includes(o.failOn)) throw new Error('--fail-on must be error, warn or never'); }
    else if (k === '--limit') o.limit = Number(need(++i, k));
    else if (k === '--no-timestamp') o.timestamp = false;
    else if (k === '--no-color') o.color = false;
    else if (k.startsWith('-')) throw new Error(`unknown option ${k}`);
    else if (!rootSet) { o.root = k; rootSet = true; }
    else throw new Error(`unexpected argument ${k}`);
  }
  if (o.json === undefined) o.json = path.join(o.outDir, 'skills-eval-report.json');
  if (o.html === undefined) o.html = path.join(o.outDir, 'skills-eval-report.html');
  return o;
}

export function main(argv, log = console.log, err = console.error) {
  let o;
  try { o = parseArgs(argv); } catch (e) { err(`skills-eval: ${e.message} (see --help)`); return 2; }
  if (o.help) {
    log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 22).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  let report;
  try {
    report = scan(o.root, { ignore: o.ignore, label: o.label, overlapThreshold: o.overlap, timestamp: o.timestamp });
  } catch (e) { err(`skills-eval: ${e.message}`); return 2; }
  if (report.totals.skills === 0) { err(`skills-eval: no SKILL.md found under ${o.root}`); return 2; }
  log(renderTable(report, { color: o.color, limit: o.limit }));
  for (const [file, body] of [[o.json, () => JSON.stringify(report, null, 2) + '\n'], [o.html, () => renderHtml(report)]]) {
    if (!file) continue;
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, body());
    log(`wrote ${file}`);
  }
  const t = report.totals;
  if (o.failOn === 'never') return 0;
  if (o.failOn === 'warn') return t.errors + t.warnings > 0 ? 1 : 0;
  return t.errors > 0 ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main(process.argv.slice(2));
