import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gate, runGate, RULES, FIXES } from '../bin/page-gate.mjs';
import { parseHtml } from '../lib/page-html.mjs';
import { tokenize } from '../lib/page-css.mjs';
import { parseSelectorList, matches } from '../lib/page-select.mjs';

const GATE = fileURLToPath(new URL('../bin/page-gate.mjs', import.meta.url));
const HOOK = fileURLToPath(new URL('../hooks/after-write.mjs', import.meta.url));
const BEFORE = fileURLToPath(new URL('../examples/before.html', import.meta.url));
const AFTER = fileURLToPath(new URL('../examples/after.html', import.meta.url));
const errors = (result) => result.findings.filter((f) => f.level === 'error');
const html = (head, body) => `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`;

function run(script, args = [], { input = '', cwd } = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...args], { cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => done({ status, stdout, stderr }));
    child.stdin.end(input);
  });
}

// --- a real site on localhost ------------------------------------------------------------------

const ROUTES = {
  '/': ['text/html', html('<link rel="stylesheet" href="css/site.css"><link rel="icon" href="/never-asked">', '<h1>Hello</h1><p>One sentence of running text.</p>')],
  '/css/site.css': ['text/css; charset=utf-8', '@import "deep/type.css"; body { font-size: 18px }'],
  '/css/deep/type.css': ['text/css', 'p { font-size: 12px }'],
  '/gone.html': ['text/html', html('<link rel="stylesheet" href="/missing.css">', '<p>One sentence of running text.</p>')],
  '/wrongtype.html': ['text/html', html('<link rel="stylesheet" href="/data.css">', '<p>One sentence of running text.</p>')],
  '/data.css': ['application/json', '{}'],
  '/file.json': ['application/json', '{}'],
};
const asked = [];
const server = createServer((request, response) => {
  asked.push(request.url);
  if (request.url === '/old') { response.writeHead(302, { location: '/' }).end(); return; }
  const route = ROUTES[request.url];
  if (!route) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'content-type': route[0] }).end(route[1]);
});
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
const SITE = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

test('live: linked and imported stylesheets are read, relative to where each one lives', async () => {
  const result = await gate([`${SITE}/`]);
  assert.deepEqual(errors(result).map((f) => f.rule), ['body-text-16']);
  assert.match(errors(result)[0].detail, /12px.*deep\/type\.css/);
  assert.deepEqual(result.pages, [`${SITE}/`]);
  assert.ok(!asked.includes('/never-asked'), 'only stylesheets are fetched');
});

test('live: a redirect is followed and the final address is the base', async () => {
  const result = await gate([`${SITE}/old`]);
  assert.deepEqual(errors(result).map((f) => f.rule), ['body-text-16']);
});

test('live: anything that could not be read is a coverage error, never a pass', async () => {
  const cases = { '/gone.html': /missing\.css.*HTTP 404/, '/wrongtype.html': /application\/json/, '/nothing': /HTTP 404/, '/file.json': /not a page/ };
  for (const [path, why] of Object.entries(cases)) {
    const result = await gate([`${SITE}${path}`]);
    assert.equal(result.pass, false, path);
    assert.ok(errors(result).some((f) => f.rule === 'coverage' && why.test(f.detail)), `${path}: ${JSON.stringify(errors(result))}`);
  }
  const closed = await gate(['http://127.0.0.1:9/']);
  assert.equal(closed.pass, false);
  assert.equal(runGate([`${SITE}/`]).pass, false, 'the sync entry point must not pass a page it never fetched');
});

test('live: the command line reads a URL and a file in one run', async () => {
  const { status, stdout } = await run(GATE, [`${SITE}/`, AFTER, '--json']);
  assert.equal(status, 1);
  assert.equal(JSON.parse(stdout).pages.length, 2);
});

// --- :has() and :host --------------------------------------------------------------------------

test('selectors: :has() matches relative to its own element', () => {
  const { elements } = parseHtml('<main id="m"><section id="a"><figure><img></figure></section><section id="b"><p>x</p></section></main>');
  const hits = (css) => {
    const { selectors, unsupported } = parseSelectorList(tokenize(css).tokens);
    assert.deepEqual(unsupported, [], css);
    return elements.filter((el) => el.attrs.id && matches(el, selectors[0])).map((el) => el.attrs.id).join();
  };
  assert.equal(hits('section:has(img)'), 'a');
  assert.equal(hits('section:has(> img)'), '');
  assert.equal(hits('section:has(> figure > img)'), 'a');
  assert.equal(hits('section:has(+ section)'), 'a');
  assert.equal(hits('section:has(~ section p)'), 'a');
  assert.equal(hits('section:not(:has(img))'), 'b');
  assert.equal(hits('section:has(main p)'), '', 'an ancestor outside the element does not count');
  assert.equal(hits('main:has(section:has(img))'), 'm');
  assert.equal(hits(':host'), '');
  assert.deepEqual(parseSelectorList(tokenize('a:has(#x .y, b)').tokens).selectors[0].specificity, [1, 1, 1]);
});

// --- fixes and switches ------------------------------------------------------------------------

test('every rule has a fix, and every finding carries it', () => {
  for (const rule of RULES) assert.ok(FIXES[rule], rule);
  const found = errors(runGate([BEFORE]));
  assert.deepEqual([...new Set(found.map((f) => f.rule))], ['no-uppercase', 'tracked-label', 'label-above-heading', 'body-text-16', 'glass-nothing-behind']);
  assert.ok(found.every((f) => f.fix === FIXES[f.rule]));
  assert.equal(runGate([AFTER]).pass, true);
});

test('rules switch off by flag or project file; coverage does not', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'page-gate-'));
  const others = 'no-uppercase,tracked-label,label-above-heading,body-text-16,glass-nothing-behind';
  const [all, coverage, unknown] = await Promise.all([
    run(GATE, [BEFORE, '--off', others], { cwd: dir }), run(GATE, [BEFORE, '--off', 'coverage']), run(GATE, [BEFORE, '--off', 'nope'])]);
  assert.equal(all.status, 0, all.stdout);
  assert.match(all.stdout, /\| no-uppercase \| off \|/);
  assert.deepEqual([coverage.status, unknown.status], [2, 2]);
  writeFileSync(join(dir, '.page-gate.json'), JSON.stringify({ off: others.split(',') }));
  assert.equal((await run(GATE, [BEFORE], { cwd: dir })).status, 0);
  writeFileSync(join(dir, '.page-gate.json'), '{ "off": "all" }');
  assert.equal((await run(GATE, [BEFORE], { cwd: dir })).status, 2);
});

// --- the hook ----------------------------------------------------------------------------------

test('hook: hands findings to the agent, stays quiet otherwise, and fails open', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'page-gate-'));
  const wrote = (file_path, cwd = dir) => run(HOOK, [], { input: JSON.stringify({ cwd, tool_name: 'Write', tool_input: { file_path } }) });
  writeFileSync(join(dir, 'draft.html'), html('<link rel="stylesheet" href="not-yet.css">', '<h1>Hi</h1><p>One sentence of running text.</p>'));
  const [bad, good, draft, script, missing, garbage] = await Promise.all([
    wrote(BEFORE), wrote(AFTER), wrote('draft.html'), wrote(HOOK), wrote('absent.html'), run(HOOK, [], { input: 'not json' })]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /7 finding\(s\)[\s\S]*How to fix:[\s\S]*on purpose, keep it/);
  for (const [name, quiet] of Object.entries({ good, draft, script, missing, garbage })) {
    assert.deepEqual([quiet.status, quiet.stderr], [0, ''], name);
  }
  writeFileSync(join(dir, '.page-gate.json'), '{ "hook": false }');
  assert.equal((await wrote(BEFORE)).status, 0);
});
