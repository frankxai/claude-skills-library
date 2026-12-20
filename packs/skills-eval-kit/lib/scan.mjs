// Find skills under a root, run every check, and summarise.
import fs from 'node:fs';
import path from 'node:path';
import { CHECKS, checkAcross, checkSkill } from './checks.mjs';

export const VERSION = '0.1.0';
const SKIP = new Set(['.git', 'node_modules', '_staging', '__pycache__', '.venv', 'venv']);

/** Every folder holding a SKILL.md (or a misnamed skill.md) under root. */
export function discover(root, { ignore = [] } = {}) {
  const absRoot = path.resolve(root);
  const ignored = ignore.map((p) => path.resolve(p));
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 10) return;
    if (ignored.some((ig) => dir === ig || dir.startsWith(ig + path.sep))) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const skillFile = entries.find((e) => e.isFile() && e.name.toLowerCase() === 'skill.md');
    if (skillFile) { found.push({ dir, file: skillFile.name }); return; }
    for (const e of entries) if (e.isDirectory() && !SKIP.has(e.name)) walk(path.join(dir, e.name), depth + 1);
  };
  walk(absRoot, 0);
  return found.sort((a, b) => a.dir.localeCompare(b.dir));
}

const RANK = { error: 0, warn: 1, info: 2 };

export function scan(root, opts = {}) {
  const absRoot = path.resolve(root);
  if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) throw new Error(`not a directory: ${root}`);
  const skills = discover(absRoot, opts).map(({ dir, file }) => {
    const rel = path.relative(absRoot, dir).split(path.sep).join('/') || '.';
    const { meta, findings } = checkSkill(dir, file, rel);
    return { rel, meta, findings };
  });
  checkAcross(skills, opts);

  const byCheck = {};
  for (const id of Object.keys(CHECKS)) byCheck[id] = { ...CHECKS[id], id, findings: 0, skills: 0 };
  const totals = { skills: skills.length, pass: 0, warn: 0, fail: 0, errors: 0, warnings: 0, infos: 0 };
  for (const s of skills) {
    s.findings.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.id.localeCompare(b.id) || (a.line ?? 0) - (b.line ?? 0));
    const ids = new Set();
    for (const f of s.findings) {
      byCheck[f.id].findings += 1;
      ids.add(f.id);
      if (f.severity === 'error') totals.errors += 1;
      else if (f.severity === 'warn') totals.warnings += 1;
      else totals.infos += 1;
    }
    for (const id of ids) byCheck[id].skills += 1;
    s.status = s.findings.some((f) => f.severity === 'error') ? 'fail' : s.findings.some((f) => f.severity === 'warn') ? 'warn' : 'pass';
    totals[s.status] += 1;
  }
  return {
    tool: 'skills-eval-kit',
    version: VERSION,
    root: opts.label ?? path.basename(absRoot),
    generatedAt: opts.timestamp === false ? null : new Date().toISOString(),
    totals,
    checks: Object.values(byCheck),
    skills,
  };
}
