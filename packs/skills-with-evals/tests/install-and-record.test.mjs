// The pack is only installable if the marketplace lists it, and its README is only honest if
// every score it quotes is the one the summary script generated. Both drifted once: the pack sat
// on main for eight weeks with no marketplace entry while the root README said no run existed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(PACK, '..', '..');
const RUN = '2026-10-06';

const read = (...parts) => readFileSync(join(...parts), 'utf8');
const rows = (markdown) =>
  markdown
    .split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| Skill') && !line.startsWith('|---'))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
// Number('') is 0, so an emptied cell would pass as a measured zero. Only n/a or a decimal is a score.
const number = (cell) => {
  if (cell === 'n/a') return null;
  assert.match(cell, /^[+-]?\d+\.\d{2}$/, `not a score: "${cell}"`);
  return Number(cell);
};

describe('skills-with-evals: installable from the marketplace', () => {
  const marketplace = JSON.parse(read(REPO, '.claude-plugin', 'marketplace.json'));
  const plugin = JSON.parse(read(PACK, '.claude-plugin', 'plugin.json'));
  const entry = marketplace.plugins.find((p) => p.name === plugin.name);

  it('has a marketplace entry under the name in its own plugin.json', () => {
    assert.ok(entry, `no marketplace entry named ${plugin.name}`);
  });

  it('points the entry at this directory', () => {
    assert.equal(resolve(REPO, entry.source), PACK);
  });

  it('does not describe the skills as proven unless every loaded skill has passed', () => {
    const table = rows(read(PACK, 'results', RUN, 'table.md'));
    const passed = table.filter((r) => r[1] === 'PASS').length;
    const loaded = readdirSync(join(PACK, 'skills')).length;
    // One passing skill must not license the word for the whole pack.
    if (passed < loaded) {
      assert.doesNotMatch(entry.description, /\b(proven|verified|tested and passing)\b/i);
    }
    if (passed === 0) {
      assert.match(entry.description, /no skill passed/i);
    }
  });

  it('ships an eval folder with three cases for every skill it loads', () => {
    for (const skill of readdirSync(join(PACK, 'skills'))) {
      for (const kind of ['outcome-a', 'outcome-b', 'no-trigger']) {
        assert.ok(existsSync(join(PACK, 'evals', skill, kind, 'case.yaml')), `${skill} lacks ${kind}`);
      }
    }
  });
});

describe('skills-with-evals: the README quotes the generated record', () => {
  const generated = new Map(rows(read(PACK, 'results', RUN, 'table.md')).map((r) => [r[0], r]));
  const quoted = rows(read(PACK, 'README.md')).filter((r) => r.length === 6);

  it('lists every skill the pack loads', () => {
    const listed = quoted.map((r) => r[0]).sort();
    assert.deepEqual(listed, readdirSync(join(PACK, 'skills')).sort());
  });

  it('quotes baseline, with-skill and delta exactly as generated', () => {
    for (const [skill, , baseline, withSkill, delta] of quoted) {
      const source = generated.get(skill);
      if (!source || source[1] === 'NOT RUN') {
        assert.deepEqual([baseline, withSkill, delta], ['n/a', 'n/a', 'n/a'], `${skill} never ran`);
        continue;
      }
      assert.equal(number(baseline), number(source[2]), `${skill} baseline`);
      assert.equal(number(withSkill), number(source[3]), `${skill} with skill`);
      assert.equal(number(delta), number(source[4]), `${skill} delta`);
    }
  });

  it('quotes a pass only where the generated verdict is a pass', () => {
    for (const [skill, verdict] of quoted) {
      if (/^PASS/i.test(verdict)) {
        assert.equal(generated.get(skill)?.[1], 'PASS', `${skill} is quoted as passing`);
      }
    }
  });
});
