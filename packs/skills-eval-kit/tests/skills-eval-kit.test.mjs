// node --test packs/skills-eval-kit/tests/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { CHECKS } from '../lib/checks.mjs';
import { parseFrontmatter } from '../lib/frontmatter.mjs';
import { scan } from '../lib/scan.mjs';
import { renderHtml, renderTable } from '../lib/render.mjs';
import { main } from '../bin/skills-eval.mjs';
import { cases, good, nearMisses, FAKE_AWS } from './fixtures.mjs';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-eval-kit-'));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));

let n = 0;
function materialize(tree) {
  const root = path.join(scratch, `case-${(n += 1)}`);
  const write = (base, node) => {
    for (const [k, v] of Object.entries(node)) {
      const p = path.join(base, k);
      if (typeof v === 'string') { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, v); }
      else write(p, v);
    }
  };
  write(root, tree);
  return root;
}
const ids = (report) => new Set(report.skills.flatMap((s) => s.findings.map((f) => f.id)));
const run = (tree) => scan(materialize(tree), { timestamp: false });

describe('good skill', () => {
  it('passes with zero findings', () => {
    const r = run(good());
    assert.equal(r.totals.skills, 1);
    assert.deepEqual([...ids(r)], []);
    assert.equal(r.skills[0].status, 'pass');
  });
  it('two unrelated good skills do not overlap', () => {
    const r = run({ ...good(), ...good('release-notes', 'Draft release notes from merged pull requests grouped by area. Use when the user asks for a changelog or a release summary for a git tag.') });
    assert.equal(r.totals.pass, 2);
  });
});

describe('every check has a failing fixture that fires it', () => {
  it('fixture table covers every check id', () => {
    assert.deepEqual(Object.keys(cases).sort(), Object.keys(CHECKS).sort());
  });
  for (const [id, tree] of Object.entries(cases)) {
    it(`${id}: ${CHECKS[id].title}`, () => {
      const r = run(tree);
      assert.ok(ids(r).has(id), `${id} did not fire; got ${[...ids(r)].join(', ') || 'nothing'}`);
      const f = r.skills.flatMap((s) => s.findings).find((x) => x.id === id);
      assert.equal(f.severity, CHECKS[id].severity);
      assert.ok(f.file && !path.isAbsolute(f.file), 'finding paths are relative to the scanned root');
    });
  }
});

describe('near misses do not fire', () => {
  for (const [id, tree] of Object.entries(nearMisses)) {
    it(`${id} stays quiet`, () => {
      const r = run(tree);
      assert.ok(!ids(r).has(id), `${id} fired on a near miss: ${JSON.stringify(r.skills[0].findings)}`);
    });
  }
  it('a fully clean near miss set still passes overall', () => {
    const r = run(nearMisses.SIZE004);
    assert.equal(r.skills[0].status, 'pass');
  });
});

describe('secrets are never echoed', () => {
  it('JSON, table and HTML omit the matched value', () => {
    const r = run(cases.SEC001);
    const outputs = [JSON.stringify(r), renderTable(r), renderHtml(r)];
    for (const o of outputs) assert.ok(!o.includes(FAKE_AWS));
    const f = r.skills[0].findings.find((x) => x.id === 'SEC001');
    assert.equal(f.file, 'leaky/scripts/deploy.sh');
    assert.equal(f.line, 2);
  });
});

describe('frontmatter parser', () => {
  it('reads block scalars and quoted values', () => {
    const p = parseFrontmatter('---\nname: "x"\ndescription: |\n  line one\n  line two\nmetadata:\n  version: "1"\n---\nbody');
    assert.equal(p.data.name, 'x');
    assert.equal(p.data.description, 'line one\nline two');
    assert.equal(p.yamlRisks.length, 0);
  });
  it('returns null without a frontmatter block', () => {
    assert.equal(parseFrontmatter('# hi'), null);
  });
  it('flags a leading flow indicator', () => {
    const p = parseFrontmatter('---\nname: x\ndescription: [draft] does things\n---\n');
    assert.equal(p.yamlRisks[0].key, 'description');
  });
});

describe('reports', () => {
  it('HTML is self-contained and escapes skill text', () => {
    const r = run(good('xss-check', 'Review <script>alert(1)</script> migrations for locking. Use when the user shares a SQL migration file and asks if it is safe.'));
    const html = renderHtml(r);
    assert.ok(html.startsWith('<!doctype html>'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(!/\b(src|href)=["']https?:/i.test(html), 'no external resources');
  });
  it('totals add up', () => {
    const r = run({ ...cases.REF001, ...good() });
    const t = r.totals;
    assert.equal(t.pass + t.warn + t.fail, t.skills);
    assert.equal(t.fail, 1);
  });
});

describe('CLI', () => {
  const quiet = () => {};
  it('exit 0 on a clean folder and writes both reports', () => {
    const root = materialize(good());
    const out = path.join(scratch, 'out-clean');
    assert.equal(main([root, '--out-dir', out, '--no-color'], quiet, quiet), 0);
    const json = JSON.parse(fs.readFileSync(path.join(out, 'skills-eval-report.json'), 'utf8'));
    assert.equal(json.totals.skills, 1);
    assert.ok(fs.readFileSync(path.join(out, 'skills-eval-report.html'), 'utf8').includes('Skills Eval Report'));
  });
  it('exit 1 on an error, 0 with --fail-on never', () => {
    const root = materialize(cases.REF001);
    assert.equal(main([root, '--no-json', '--no-html'], quiet, quiet), 1);
    assert.equal(main([root, '--no-json', '--no-html', '--fail-on', 'never'], quiet, quiet), 0);
  });
  it('--fail-on warn fails on a warning-only folder', () => {
    const root = materialize(cases.TRG002);
    assert.equal(main([root, '--no-json', '--no-html'], quiet, quiet), 0);
    assert.equal(main([root, '--no-json', '--no-html', '--fail-on', 'warn'], quiet, quiet), 1);
  });
  it('exit 2 on usage errors and empty folders', () => {
    assert.equal(main(['--bogus'], quiet, quiet), 2);
    assert.equal(main([path.join(scratch, 'nope')], quiet, quiet), 2);
    const empty = fs.mkdtempSync(path.join(scratch, 'empty-'));
    assert.equal(main([empty], quiet, quiet), 2);
  });
  it('--ignore skips a folder', () => {
    const root = materialize({ ...good(), ...cases.REF001 });
    const lines = [];
    assert.equal(main([root, '--ignore', path.join(root, 'broken-link'), '--no-json', '--no-html', '--no-color'], (l) => lines.push(l), quiet), 0);
    assert.match(lines.join('\n'), /1 skill\(s\)/);
  });
  it('runs as a process with node alone', () => {
    const root = materialize(good());
    const p = spawnSync(process.execPath, [path.join(KIT, 'bin/skills-eval.mjs'), root, '--no-json', '--no-html'], { encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    assert.match(p.stdout, /pass 1/);
  });
});

describe('review regressions (PR #153)', () => {
  it('a secret in the description is redacted from JSON, table and HTML', () => {
    const tree = { 'desc-leak': { 'SKILL.md': `---\nname: desc-leak\ndescription: Review migrations with key ${FAKE_AWS}. Use when the user shares a SQL migration file and asks if it is safe.\n---\n\nBody.\n`, 'references/a.md': '# A\n' } };
    const r = run(tree);
    assert.ok(ids(r).has('SEC001'));
    for (const o of [JSON.stringify(r), renderTable(r), renderHtml(r)]) assert.ok(!o.includes(FAKE_AWS));
    assert.match(r.skills[0].meta.description, /\[REDACTED\]/);
  });
  it('YAML comments are not part of the value', () => {
    assert.equal(parseFrontmatter('---\nname: migration-review # routing name\n---\n').data.name, 'migration-review');
    assert.equal(parseFrontmatter('---\nname: "migration-review" # c\n---\n').data.name, 'migration-review');
    assert.equal(parseFrontmatter("---\nname: 'it''s' # c\n---\n").data.name, "it's");
    const r = run({ 'migration-review': { 'SKILL.md': '---\nname: migration-review # routing name\ndescription: Review a Postgres migration for locking, data loss and rollback risk. Use when the user shares a SQL migration file.\n---\n\nBody.\n', 'references/a.md': '# A\n' } });
    assert.ok(!ids(r).has('FM003') && !ids(r).has('FM004'), JSON.stringify(r.skills[0].findings));
  });
  it('a three-backtick fence inside a four-backtick block stays an example', () => {
    const md = '\n````md\n```js\n[example](not-a-real-file.md)\nSee scripts/nope.py\n```\n````\n\nAfter.\n';
    const r = run({ 'nested-fence': { 'SKILL.md': `---\nname: nested-fence\ndescription: Review a Postgres migration for locking, data loss and rollback risk. Use when the user shares a SQL migration file.\n---\n${md}`, 'references/a.md': '# A\n' } });
    assert.deepEqual([...ids(r)], []);
  });
  it('an unclosed four-backtick fence still fires STR001', () => {
    const r = run({ 'open-four': { 'SKILL.md': '---\nname: open-four\ndescription: x\n---\n\n````md\n```\n```\n', 'references/a.md': '# A\n' } });
    assert.ok(ids(r).has('STR001'));
  });
  it('discovers skills through a directory symlink, without looping', () => {
    const target = materialize(good());
    const root = fs.mkdtempSync(path.join(scratch, 'linked-'));
    fs.symlinkSync(target, path.join(root, 'library'), 'dir');
    fs.symlinkSync(root, path.join(root, 'loop'), 'dir');
    const r = scan(root, { timestamp: false });
    assert.equal(r.totals.skills, 1);
    assert.equal(r.skills[0].rel, 'library/migration-review');
  });
});
