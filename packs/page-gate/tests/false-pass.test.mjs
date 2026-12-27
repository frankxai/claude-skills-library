// Pages a browser would show as failing, each written so that a shortcut in the reader would call
// them clean. Most come from the reviews on pull request 164.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gate, runGate } from '../bin/page-gate.mjs';
import { isPrivateAddress } from '../lib/page-fetch.mjs';

const PACK = fileURLToPath(new URL('..', import.meta.url));
const COPY = '<h1>Hello there</h1><p>One sentence of running text.</p>';
const page = (css, body = COPY) => `<!doctype html><html lang="en"><head><style>${css}</style></head><body>${body}</body></html>`;

// Gates in-memory files; the first one is the page.
function judge(files) {
  const map = new Map(Object.entries(files).map(([name, text]) => [resolve(name), text]));
  const io = { read: (p) => map.get(p), isFile: (p) => map.has(p), isDir: () => false, list: () => [] };
  return runGate([Object.keys(files)[0]], { io });
}
const failing = (result) => [...new Set(result.findings.filter((f) => f.level === 'error').map((f) => f.rule))].join();
const rules = (css, body) => failing(judge({ 'page.html': page(css, body) }));

test('custom properties are computed where they are set', () => {
  assert.equal(rules(':root { --a: var(--b); --b: 12px } p { --b: 18px; font-size: var(--a) }'), 'body-text-16');
  assert.equal(rules(':root { --a: var(--b); --b: 18px } p { --b: 12px; font-size: var(--a) }'), '');
  assert.equal(rules(':root { --b: 12px } p { --b: inherit; font-size: var(--b) }'), 'body-text-16');
  assert.equal(rules('p { --a: var(--b); --b: var(--a, 20px); font-size: var(--a) }'), 'coverage', 'a loop has no value');
  assert.equal(rules('p { --a: var(--b, var(--a)); --b: 18px; font-size: var(--a, 12px) }'), 'body-text-16', 'an unused fallback still loops');
  assert.equal(rules('p { --a: var(--b, var(--c)); --b: 12px; --c: 18px; font-size: var(--a, 18px) }'), 'body-text-16');
});

test('layers are ordered as a browser orders them', () => {
  const small = 'p { font-size: 12px }';
  const large = 'p { font-size: 18px }';
  const loud = (css) => css.replace('px', 'px !important');
  assert.equal(rules(`@layer first, last; @layer first { ${loud(small)} } @layer last { ${loud(large)} }`), 'body-text-16');
  assert.equal(rules(`@layer first { ${loud(small)} } ${loud(large)}`), 'body-text-16', 'an important layer beats unlayered');
  assert.equal(rules(`@layer first, last; @layer last { ${large} } @layer first { ${small} }`), '');
  assert.equal(rules(`@layer a { ${small} @layer b { ${large} } }`), 'body-text-16', 'a layer beats the ones nested in it');
  assert.equal(rules(`@layer a.b, c; @layer c { ${small} } @layer a { @layer b { ${large} } }`), 'body-text-16');
});

test('an import keeps its layer, its conditions and its place', () => {
  const large = 'p { font-size: 18px }';
  const small = 'p { font-size: 12px }';
  const run = (css, safe = large) => failing(judge({ 'page.html': page(css), 'safe.css': safe }));
  assert.equal(run(`@import "safe.css" layer(first); @layer second { ${small} }`), 'body-text-16');
  assert.equal(run(`@import "safe.css" layer; @layer second { ${small} }`), 'body-text-16');
  assert.equal(run('@layer low, high; @import "safe.css" layer(high); @layer low { p { font-size: 12px } }'), '');
  assert.equal(run('@import "safe.css" supports(not (display: grid)); body { font-size: 12px }'), 'body-text-16');
  assert.equal(run('@import "safe.css" print; body { font-size: 12px }'), 'body-text-16');
  assert.equal(run(`${small} @import "safe.css";`, 'body p { font-size: 18px }'), 'body-text-16', 'a late import is ignored');
});

test('a state nobody has triggered cannot hide a failure, and one that adds a failure is named', () => {
  assert.equal(rules('p { font-size: 18px } p:not(:hover) { font-size: 12px }'), 'body-text-16');
  assert.equal(rules('p { font-size: 12px } p:hover { font-size: 18px }'), 'body-text-16');
  const form = '<form><input type="checkbox"><p>One sentence of running text.</p></form>';
  assert.equal(rules('p { font-size: 12px } form:has(input:checked) p { font-size: 18px }', form), 'body-text-16');
  assert.equal(rules('p { font-size: 12px } form:has(input:checked) p { font-size: 18px }', form.replace('<input', '<input checked')), '');
  const hover = judge({ 'page.html': page('p:hover { font-size: 12px }') }).findings;
  assert.equal(hover.length, 1);
  assert.match(hover[0].detail, /once something is hovered/);
  assert.equal(judge({ 'page.html': page('p { font-size: 12px }') }).findings.length, 1, 'the two passes report one cause once');
});

test('a selector no browser accepts does not count as an override', () => {
  assert.equal(rules('p { font-size: 12px } p:has(span:has(em)) { font-size: 18px }', '<p><span><em>More copy.</em></span></p>'), 'coverage');
  assert.match(rules('p { font-size: 12px } p:has(:is(b:has(i))) { font-size: 18px }'), /coverage/);
});

test('declarations after a nested rule come after it', () => {
  assert.equal(rules('p { font-size: 12px; @media (min-width: 0px) { font-size: 18px } font-size: 12px }'), 'body-text-16');
  assert.equal(rules('p { font-size: 12px; & { font-size: 12px } font-size: 18px }'), '');
  assert.equal(rules('@media screen { p { @media (min-width: 0px) { font-size: 18px } font-size: 12px; } }'), 'body-text-16');
});

test('the all shorthand resets what the gate judges', () => {
  assert.equal(rules('body { font-size: 12px } p { font-size: 18px; all: inherit }'), 'body-text-16');
  assert.equal(rules('body { font-size: 12px } p { all: unset; font-size: 18px }'), '');
  assert.equal(rules('p { font-size: 12px } p { all: initial }'), '');
  assert.equal(rules('p { all: revert }'), 'coverage', 'the browser default is not guessed');
  assert.equal(rules('.kicker { letter-spacing: 2px } .kicker { all: unset }', '<h1>Hello there</h1><p class="kicker">Short words</p>'), '');
});

test('a label from CSS counts only when it is really written', () => {
  const news = 'h1::before { content: "News" }';
  assert.equal(rules(news), 'label-above-heading');
  assert.equal(rules(`${news} h1::before { content: none }`), '');
  assert.equal(rules(`h1::before { content: none } ${news}`), 'label-above-heading');
  assert.equal(rules(`h1::before { content: "News" !important } h1::before { content: none }`), 'label-above-heading');
  assert.equal(rules(`${news} h1::before { display: none }`), '');
  assert.equal(rules('h1::before { --word: "News"; content: var(--word) }'), 'label-above-heading');
  const alone = (css) => failing(judge({ 'site.css': css }));
  assert.equal(alone(news), 'label-above-heading');
  assert.equal(alone(`${news} h1::before { content: none }`), '');
});

test('a head that is never closed ends where the body starts', () => {
  const css = '<style>p { font-size: 12px }</style>';
  for (const markup of [`<head><title>T</title>${css}<body>${COPY}</body>`, `<head><title>T</title>${css}${COPY}`,
    `<html><head>${css}<body>${COPY}</html>`, `<title>T</title>${css}${COPY}`, `<head>${css}<noscript><link href="x"><body>${COPY}`]) {
    assert.match(failing(judge({ 'page.html': markup })), /body-text-16/, markup);
  }
});

test('capitals are read through inline elements, not across separate boxes', () => {
  const words = ['READ', 'THE', 'FULL', 'STORY', 'NOW'];
  const spans = words.map((w) => `<span>${w}</span>`).join(' ');
  assert.equal(rules('', `<h1>${spans}</h1>`), 'caps-text');
  assert.equal(rules('', `<h1>READ <em>THE FULL</em> STORY NOW</h1>`), 'caps-text');
  assert.equal(rules('h1 { display: flex }', `<h1>${spans}</h1>`), '', 'flex items are separate boxes');
  assert.equal(rules('span { display: inline-block }', `<div>${spans}</div>`), '');
  assert.equal(rules('', `<h1>${words.join('<br>')}</h1>`), 'caps-text', 'own text is still read as one');
  assert.equal(rules('', '<p>Read <span>THE</span> <span>FULL</span> <span>STORY</span> now</p>'), '');
});

test('a hidden element between a label and its heading does not separate them', () => {
  const label = '<span class="eyebrow">New release</span>';
  assert.equal(rules('', `${label}<div hidden>gone</div><h1>Title for the page</h1>`), 'label-above-heading');
  assert.equal(rules('.x { display: none }', `${label}<header><i class="x">gone</i><h1>Title for the page</h1></header>`), 'label-above-heading');
  assert.equal(rules('', `<span class="eyebrow" hidden>New release</span><h1>Title for the page</h1>`), '');
});

test('the hook and the command run when the plugin folder is reached through a link', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'page-gate-')), 'linked');
  symlinkSync(PACK, link, 'junction');
  const input = JSON.stringify({ cwd: link, tool_input: { file_path: 'examples/before.html' } });
  const flags = [[], ['--preserve-symlinks-main']];
  for (const extra of flags) {
    assert.equal(spawnSync(process.execPath, [...extra, join(link, 'hooks/after-write.mjs')], { input }).status, 2);
    assert.equal(spawnSync(process.execPath, [...extra, join(link, 'bin/page-gate.mjs'), join(PACK, 'examples/before.html')]).status, 1);
  }
});

test('files are decoded the way a browser decodes them', () => {
  const dir = mkdtempSync(join(tmpdir(), 'page-gate-'));
  const text = page('p { font-size: 12px }');
  writeFileSync(join(dir, 'wide.html'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
  writeFileSync(join(dir, 'odd.html'), text.replace('<head>', '<head><meta charset="no-such-set">'));
  assert.equal(failing(runGate([join(dir, 'wide.html')])), 'body-text-16');
  assert.equal(failing(runGate([join(dir, 'odd.html')])), 'coverage');
});

// --- what a live page can make the gate ask for ----------------------------------------------------

const asked = [];
const ROUTES = {
  '/wide': ['text/html; charset=utf-16le', Buffer.from(page('p { font-size: 12px }'), 'utf16le')],
  '/odd': ['text/html; charset=no-such-set', page('')],
  '/packed': ['text/html', gzipSync(page('p { font-size: 12px }')), { 'content-encoding': 'gzip' }],
  '/loop': [null, '', { location: '/loop' }],
};
const listen = async (handler) => {
  const server = createServer(handler);
  await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
  after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
};
const inner = await listen((request, response) => {
  asked.push(request.url);
  response.writeHead(200, { 'content-type': 'text/css' }).end('p { font-size: 18px }');
});
const site = await listen((request, response) => {
  if (request.url === '/link') { response.writeHead(200, { 'content-type': 'text/html' }).end(`<link rel="stylesheet" href="${inner}/link">${COPY}`); return; }
  if (request.url === '/import') { response.writeHead(200, { 'content-type': 'text/html' }).end(page(`@import "${inner.replace('127.0.0.1', 'localhost')}/import";`)); return; }
  if (request.url === '/hop') { response.writeHead(200, { 'content-type': 'text/html' }).end(`<link rel="stylesheet" href="/jump">${COPY}`); return; }
  if (request.url === '/jump') { response.writeHead(302, { location: `${inner}/jump` }).end(); return; }
  const [type, body, extra] = ROUTES[request.url];
  response.writeHead(type ? 200 : 302, { ...(type ? { 'content-type': type } : {}), ...extra }).end(body);
});

test('live: a page cannot send the gate to a private address the caller did not name', async () => {
  for (const path of ['/link', '/import', '/hop']) {
    const result = await gate([`${site}${path}`]);
    assert.match(result.findings.find((f) => f.rule === 'coverage')?.detail ?? '', /private address/, path);
  }
  assert.deepEqual(asked, [], 'no request reached the other server');
  for (const address of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const address of ['93.184.216.34', '172.32.0.1', '2606:4700::1111']) assert.equal(isPrivateAddress(address), false, address);
});

test('live: encodings, packing and redirect loops', async () => {
  assert.equal(failing(await gate([`${site}/wide`])), 'body-text-16');
  assert.equal(failing(await gate([`${site}/packed`])), 'body-text-16');
  assert.equal(failing(await gate([`${site}/odd`])), 'coverage');
  assert.match((await gate([`${site}/loop`])).findings[0].detail, /redirects more than/);
});
