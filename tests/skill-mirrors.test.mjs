// One skill, one body. A skill name may appear in more than one place only as an
// exact mirror: packs/skills-with-evals ships copies of free-skills so the pack
// installs on its own, and a copy that drifts means the plugin users install is
// not the skill the library documents (or the one the evals graded).
//
// Rule: every directory whose SKILL.md declares the same `name:` must hold the same
// files with the same bytes. `evals/` is excluded: eval cases live next to whichever
// copy runs them. To fix a failure, edit one copy and copy it over the others.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '_staging']);
const MIRROR_EXCLUDE = new Set(['evals']);

function findSkillFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) findSkillFiles(full, out);
    else if (entry.name === 'SKILL.md' && dir !== ROOT) out.push(full);
  }
  return out;
}

function skillName(file) {
  const fm = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const m = fm && fm[1].match(/^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m);
  return m ? m[1] : null;
}

function listFiles(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (MIRROR_EXCLUDE.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, base, out);
    else if (statSync(full).isFile()) out.push(relative(base, full).split('\\').join('/'));
  }
  return out.sort();
}

const groups = new Map();
for (const file of findSkillFiles(ROOT)) {
  const name = skillName(file);
  if (!name) continue;
  if (!groups.has(name)) groups.set(name, []);
  groups.get(name).push(dirname(file));
}
const mirrored = [...groups].filter(([, dirs]) => dirs.length > 1);

describe('skill mirrors: a repeated skill name is an exact copy', () => {
  it('finds the skills-with-evals mirrors (guards against a scan that silently finds nothing)', () => {
    assert.ok(mirrored.length >= 10, `expected at least 10 mirrored skills, found ${mirrored.length}`);
  });

  for (const [name, dirs] of mirrored) {
    it(`${name}: ${dirs.map((d) => relative(ROOT, d)).join(' == ')}`, () => {
      const [first, ...rest] = dirs;
      const expected = listFiles(first);
      for (const other of rest) {
        const where = `${relative(ROOT, first)} vs ${relative(ROOT, other)}`;
        assert.deepEqual(listFiles(other), expected, `${name}: file lists differ (${where})`);
        for (const f of expected) {
          const same = readFileSync(join(first, f)).equals(readFileSync(join(other, f)));
          assert.ok(same, `${name}: ${f} differs (${where}); edit one copy and copy it over the other`);
        }
      }
    });
  }
});
