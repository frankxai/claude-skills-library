// The gift is only worth giving if what a buyer downloads is the pack's own skill and cases, and
// its result is the output of the recording script rather than a table typed by hand.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'ai-architect-review';
const GIFT = join(PACK, 'gift', SKILL);
const read = (...parts) => readFileSync(join(...parts), 'utf8');

describe('gift: one skill with its eval suite and its recorded failures', () => {
  it('ships the skill byte-for-byte as the pack ships it', () => {
    assert.equal(read(GIFT, 'SKILL.md'), read(PACK, 'skills', SKILL, 'SKILL.md'));
    assert.equal(read(GIFT, 'SOURCE.md'), read(PACK, 'skills', SKILL, 'SOURCE.md'));
  });

  it('ships the three eval cases unchanged', () => {
    for (const c of ['no-trigger', 'outcome-a', 'outcome-b']) {
      assert.ok(existsSync(join(GIFT, 'evals', c, 'case.yaml')), `missing ${c}`);
      assert.equal(read(GIFT, 'evals', c, 'case.yaml'), read(PACK, 'evals', SKILL, c, 'case.yaml'));
      assert.match(read(GIFT, 'evals', c, 'case.yaml'), new RegExp(`name: ${SKILL}--${c}`));
    }
  });

  it('renders ai-architect-review-run-result.md from the recorded aggregate, not by hand', () => {
    const r = spawnSync(process.execPath, [join(PACK, 'scripts', 'gift-result.mjs'), SKILL, '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });

  it('names the failing case and records FAIL rather than a pass', () => {
    const result = read(PACK, 'gift', `${SKILL}-run-result.md`);
    assert.match(result, /\| Verdict, recorded \| FAIL \|/);
    assert.match(result, /\| outcome-a \| with \|.*timed out after 300s/);
    assert.doesNotMatch(result, /\bPASS\b/);
  });

  it('states the limits of the record next to it', () => {
    const gift = read(PACK, 'gift', 'README.md');
    assert.match(gift, /not a benchmark/i);
    assert.match(gift, /not independent/i);
    assert.match(gift, /probe/i);
  });

  it('is linked from the pack README', () => {
    assert.match(read(PACK, 'README.md'), /gift\/ai-architect-review\//);
  });

  it('names the revision it measured and the copy it ships', () => {
    const rev = JSON.parse(read(PACK, 'results', '2026-10-06', 'skill-revisions.json'));
    const row = rev.skills.find((s) => s.name === SKILL);
    const cur = createHash('sha256').update(read(GIFT, 'SKILL.md')).digest('hex');
    assert.equal(cur, row.currentSha256);
    assert.match(read(PACK, 'gift', 'README.md'), new RegExp(row.runSha256.slice(0, 8)));
  });
});
