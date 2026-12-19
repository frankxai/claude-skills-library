// The 2026-10-06 table is a record of the skill copies as they were then. All ten copies have
// changed since. This test keeps the revision file true to the files on disk, and keeps the
// README stating that the table is history rather than a verdict on what installs today.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(...parts), 'utf8');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const REV = JSON.parse(read(PACK, 'results', '2026-10-06', 'skill-revisions.json'));

describe('skills-with-evals: the recorded run is tied to the revisions it measured', () => {
  it('lists every skill in the pack exactly once', () => {
    const onDisk = readdirSync(join(PACK, 'skills')).sort();
    assert.deepEqual(REV.skills.map((s) => s.name).sort(), onDisk);
  });

  it('matches the sha256 of every skill file as it ships now', () => {
    for (const s of REV.skills) {
      const cur = sha(readFileSync(join(PACK, 'skills', s.name, 'SKILL.md')));
      assert.equal(s.currentSha256, cur, `${s.name} changed since results/2026-10-06/skill-revisions.json was generated`);
    }
  });

  it('reports the skills whose copies differ from the ones the run measured', () => {
    const changed = REV.skills.filter((s) => s.runSha256 !== s.currentSha256).map((s) => s.name);
    assert.ok(changed.length > 0, 'a run that no copy has changed from needs no warning');
    assert.deepEqual([...REV.changedSinceRun].sort(), changed.sort());
  });

  it('keeps the README saying the table is history, not a verdict on today', () => {
    const readme = read(PACK, 'README.md');
    assert.match(readme, /skill-revisions\.json/);
    assert.match(readme, /history, not a verdict on the files you install today/);
    assert.match(readme, /No rerun has happened/);
  });

  it('states the case count the eval folders actually contain', () => {
    const evals = join(PACK, 'evals');
    let count = 0;
    for (const skill of readdirSync(evals)) {
      for (const c of readdirSync(join(evals, skill))) {
        if (existsSync(join(evals, skill, c, 'case.yaml'))) count++;
      }
    }
    assert.equal(count, 38);
    assert.match(read(PACK, 'README.md'), /38 cases/);
  });
});
