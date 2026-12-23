import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname, basename } from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runGate, renderMarkdown, main, RULES } from '../bin/page-gate.mjs';
import { tokenize, parseCss, stringify } from '../lib/page-css.mjs';
import { parseHtml, ownText, allText } from '../lib/page-html.mjs';
import { parseSelectorList, matches } from '../lib/page-select.mjs';
import { evalLength, evalMedia, alphaOf, substituteVars, readBackground } from '../lib/page-values.mjs';

const GATE = fileURLToPath(new URL('../bin/page-gate.mjs', import.meta.url));
const EXAMPLES = fileURLToPath(new URL('../examples', import.meta.url));
const SITE = resolve('/virtual/site');

// An in-memory site, so the suite needs no temp directory and runs inside a read-only sandbox.
function memory(files) {
  const store = new Map(Object.entries(files).map(([name, text]) => [resolve(SITE, name), text]));
  const dirs = new Set();
  for (const path of store.keys()) for (let d = dirname(path); d !== dirname(d); d = dirname(d)) dirs.add(d);
  return {
    read: (path) => store.get(resolve(path)),
    isFile: (path) => store.has(resolve(path)),
    isDir: (path) => dirs.has(resolve(path)),
    list: (dir) => [...store.keys(), ...dirs].filter((p) => dirname(p) === resolve(dir)).map((p) => basename(p)),
  };
}
const gate = (files, targets = ['.'], options = {}) => runGate(targets.map((t) => resolve(SITE, t)), { io: memory(files), ...options });
const errorsOf = (result) => result.findings.filter((f) => f.level === 'error').map((f) => f.rule);
const details = (result, rule) => result.findings.filter((f) => f.rule === rule).map((f) => f.detail).join('\n');
const page = (css, body, head = '') => `<!doctype html><html lang="en"><head><title>t</title>${head}<style>${css}</style></head><body>${body}</body></html>`;
const html = (css, body, head) => gate({ 'index.html': page(css, body, head) });

const SKY = 'body { margin: 0; font: 17px/1.6 Inter, sans-serif; background: #070b18 radial-gradient(circle at 20% 0%, #24306b, transparent 60%); }';
const PANE = '.pane { background: rgba(255,255,255,.08); backdrop-filter: blur(24px) saturate(140%); }';
const COPY = '<main class="pane"><h1>Living design for every page</h1><p>Frosted panes over a deep sky, in sentence case.</p></main>';

// --- the whole gate ---------------------------------------------------------------------------

test('a living design page passes every rule', () => {
  const result = html(`${SKY} ${PANE} h1 { letter-spacing: -0.02em; font-size: clamp(2.2rem, 6vw, 4rem); }`, COPY);
  assert.deepEqual(result.findings, []);
  assert.equal(result.pass, true);
  assert.match(renderMarkdown(result), /# Page gate: PASS/);
});

test('the report names every rule and fails on a page that breaks them all', () => {
  const result = html(
    'body { font-size: 14px; background: #101010; } .eyebrow { text-transform: uppercase; letter-spacing: .18em; } .card { backdrop-filter: blur(12px); }',
    '<p class="eyebrow">New release</p><h1>Ship faster</h1><div class="card"><p>Flat colour behind this card.</p></div><span>READ THE FULL STORY NOW</span>',
  );
  assert.equal(result.pass, false);
  for (const rule of ['no-uppercase', 'caps-text', 'tracked-label', 'label-above-heading', 'body-text-16', 'glass-nothing-behind']) {
    assert.ok(errorsOf(result).includes(rule), `${rule} should fire`);
  }
  const report = renderMarkdown(result);
  for (const rule of RULES) assert.ok(report.includes(`| ${rule} |`));
});

test('the living-design-page skill ships a starting point that passes its own gate', () => {
  const skill = readFileSync(new URL('../skills/living-design-page/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /^---\r?\nname: living-design-page\r?\ndescription: .{80,1024}\r?\n---\r?\n/);
  assert.doesNotMatch(skill, /\$\d/, 'the skill loader substitutes positional arguments');
  const css = /```css\r?\n([\s\S]*?)```/.exec(skill)[1];
  assert.deepEqual(html(css, COPY).findings, []);
  assert.match(css, /prefers-reduced-transparency/, 'the starting point keeps a designed still for reduced transparency');
});

// --- no-uppercase and caps-text ---------------------------------------------------------------

test('no-uppercase: fires wherever the declaration sits, matched or not', () => {
  const cases = {
    'an unused rule': '.never-used { text-transform: uppercase; }',
    'inside @media': '@media (min-width: 600px) { h2 { text-transform: uppercase } }',
    'inside @keyframes': '@keyframes shout { to { text-transform: uppercase } }',
    'through a custom property': ':root { --case: uppercase } h2 { text-transform: var(--case) }',
    'a nested rule': '.card { & .title { text-transform: UPPERCASE } }',
    'small caps': 'h3 { font-variant: small-caps }',
    'small caps longhand': 'h3 { font-variant-caps: all-small-caps }',
  };
  for (const [name, css] of Object.entries(cases)) {
    assert.deepEqual(errorsOf(html(`${SKY} ${css}`, '<h1>Sentence case title</h1>')), ['no-uppercase'], name);
  }
  const inline = html(SKY, '<h1 style="text-transform: uppercase">Sentence case title</h1>');
  assert.deepEqual(errorsOf(inline), ['no-uppercase']);
});

test('no-uppercase: the word in a comment, a string, a class name or another value does not fire', () => {
  const css = `${SKY} /* text-transform: uppercase */ .uppercase-note { color: red; text-transform: none }
    h1::after { content: "text-transform: uppercase" } p { text-transform: lowercase }`;
  assert.deepEqual(html(css, '<h1>Sentence case title</h1><p class="uppercase-note">Plain copy here.</p>').findings, []);
});

test('no-uppercase: an undefined custom property is a coverage error, not a pass', () => {
  assert.deepEqual(errorsOf(html(`${SKY} h1 { text-transform: var(--missing) }`, '<h1>Title here</h1>')), ['coverage']);
  assert.deepEqual(html(`${SKY} h1 { text-transform: var(--missing, none) }`, '<h1>Title here</h1>').findings, []);
});

test('caps-text: copy typed in capitals fires; acronyms and code do not', () => {
  assert.deepEqual(errorsOf(html(SKY, '<h1>WELCOME TO THE FUTURE</h1>')), ['caps-text']);
  assert.deepEqual(html(SKY, '<h1>API and SEO basics</h1><p>Use the MCP CLI.</p><pre>SELECT * FROM USERS WHERE ACTIVE</pre>').findings, []);
  assert.deepEqual(errorsOf(html(`${SKY} .cta::after { content: "LIMITED TIME OFFER" }`, '<a class="cta" href="/x">See pricing</a>')), ['caps-text']);
});

// --- tracked-label ----------------------------------------------------------------------------

test('tracked-label: positive letter-spacing on a label fires by name, by tag, by shape and by inheritance', () => {
  const cases = [
    ['.kicker { letter-spacing: .1em }', '<h1>Title for the page</h1><span class="kicker">Fresh</span>'],
    ['small { letter-spacing: 1px }', '<p>Body copy for the page.</p><small>Fine print</small>'],
    ['.x { letter-spacing: 0.05rem }', '<h1>Title for the page</h1><p>Copy.</p><div class="x">Just three words</div>'],
    ['.wrap { letter-spacing: 2px }', '<h1>Title for the page</h1><div class="wrap"><span class="badge">Beta</span></div>'],
    [':root { --track: .2em } .chip { letter-spacing: var(--track) }', '<h1>Title for the page</h1><em class="chip">New</em>'],
  ];
  for (const [css, body] of cases) assert.ok(errorsOf(html(`${SKY} ${css}`, body)).includes('tracked-label'), css);
});

test('tracked-label: negative or zero tracking passes, and tracking on a heading only warns', () => {
  assert.deepEqual(html(`${SKY} .kicker { letter-spacing: -0.01em } small { letter-spacing: normal }`,
    '<h1>Title</h1><p>Copy.</p><span class="kicker">Fresh</span> <small>Fine print</small>').findings, []);
  const result = html(`${SKY} h1 { letter-spacing: .02em }`, '<h1>A heading that runs well past five words</h1>');
  assert.equal(result.pass, true);
  assert.deepEqual(result.findings.map((f) => `${f.level}:${f.rule}`), ['warn:tracked-text']);
});

test('tracked-label: a spacing value the gate cannot resolve is a coverage error', () => {
  assert.deepEqual(errorsOf(html(`${SKY} .kicker { letter-spacing: var(--nope) }`, '<span class="kicker">Fresh</span>')), ['coverage']);
});

// --- label-above-heading ----------------------------------------------------------------------

test('label-above-heading: fires for a named label, a short line, a wrapped label, a label inside the heading and CSS text', () => {
  const cases = [
    [SKY, '<p class="eyebrow">Product update</p><h2>Faster builds</h2>'],
    [SKY, '<span>Chapter one</span><h2>Faster builds</h2>'],
    [SKY, '<div><div><small>Since 2024</small></div></div><h2>Faster builds</h2>'],
    [SKY, '<h2><span class="overline">Guide</span> Faster builds</h2>'],
    [SKY, '<time>3 December 2026</time><h1>Faster builds</h1>'],
    [`${SKY} h2::before { content: "Features"; display: block }`, '<h2>Faster builds</h2>'],
    [`${SKY} .title:before { content: "Part"; }`, '<h3 class="title">Faster builds</h3>'],
    [SKY, '<span class="eyebrow">Product update</span><div class="heading-wrap"><hgroup><h2>Faster builds</h2></hgroup></div>'],
  ];
  for (const [css, body] of cases) assert.deepEqual(errorsOf(html(css, body)), ['label-above-heading'], body);
});

test('label-above-heading: prose, navigation, another heading and decorative CSS do not fire', () => {
  const body = `<p>The paragraph before a heading closes the last section properly.</p><h2>Next section</h2>
    <a href="/">Back to home</a><h2>After a link</h2>
    <h2>One heading</h2><h3>Then another</h3>
    <nav><a href="/a">Docs</a></nav><h2>After navigation</h2>
    <p>Done.</p><h2>Ends a sentence</h2>
    <img alt="Logo" src="logo.png"><h2>After an image</h2>`;
  assert.deepEqual(html(`${SKY} h2::before { content: ""; } h3::before { content: "\\2192"; }`, body).findings, []);
});

// --- body-text-16 -----------------------------------------------------------------------------

test('body-text-16: fires on every way body text ends up under 16px', () => {
  const cases = {
    'body in px': ['body { font-size: 15px }', '<p>Copy.</p>'],
    'font shorthand': ['body { font: 400 14px/1.5 Inter, sans-serif }', '<p>Copy.</p>'],
    'rem against a shrunken root': ['html { font-size: 62.5% } p { font-size: 1.4rem }', '<p>Copy.</p>'],
    'an em chain': ['.a { font-size: .9em } .b { font-size: .9em }', '<div class="a"><div class="b"><p>Copy.</p></div></div>'],
    'a keyword': ['li { font-size: small }', '<ul><li>List item</li></ul>'],
    'calc': ['p { font-size: calc(1rem - 2px) }', '<p>Copy.</p>'],
    'the browser default for small': ['', '<small>This fine print runs for well over twelve words so it reads as running body text.</small>'],
    'a sentence in a div': ['.note { font-size: 13px }', '<div class="note">This note is one full sentence of body text.</div>'],
    'a span inside a paragraph': ['.fine { font-size: 12px }', '<p><span class="fine">Small copy hiding in a span.</span></p>'],
    'a link inside a list item': ['li a { font-size: 13px }', '<ul><li><a href="/x">Read the guide</a></li></ul>'],
    'rem against a root the gate can read': [':root { --base: 10px } html { font-size: var(--base) } p { font-size: 1.5rem }', '<p>Copy.</p>'],
    'an inline style': ['', '<p style="font-size: 12px">Copy.</p>'],
    '!important beating a later rule': ['p { font-size: 14px !important } p { font-size: 18px }', '<p>Copy.</p>'],
    'specificity beating order': ['#lead { font-size: 14px } p { font-size: 18px }', '<p id="lead">Copy.</p>'],
    'an unlayered rule beating a layer': ['@layer base { p { font-size: 18px } } p { font-size: 14px }', '<p>Copy.</p>'],
    'smaller': ['p { font-size: smaller }', '<p>Copy.</p>'],
    'points': ['p { font-size: 11pt }', '<p>Copy.</p>'],
  };
  for (const [name, [css, body]] of Object.entries(cases)) {
    const result = gate({ 'index.html': page(css, body) });
    assert.deepEqual(errorsOf(result), ['body-text-16'], `${name}: ${details(result, 'body-text-16') || 'no finding'}`);
  }
});

test('body-text-16: 16px and above passes, however it is written', () => {
  const cases = [
    ['body { font-size: 100% } p { font-size: 1rem }', '<p>Copy.</p>'],
    ['html { font-size: 62.5% } body { font-size: 1.6rem }', '<p>Copy.</p>'],
    ['p { font-size: 14px } p.lead { font-size: 16px }', '<p class="lead">Copy.</p>'],
    ['p { font-size: 14px } @layer late { p { font-size: 20px } } article p { font-size: 1em }', '<article><p>Copy.</p></article>'],
    ['p { font-size: clamp(1rem, 0.9rem + 1vw, 1.25rem) }', '<p>Copy.</p>'],
    ['p { font-size: max(16px, 1vw) }', '<p>Copy.</p>'],
    ['@supports not (display: grid) { p { font-size: 10px } }', '<p>Copy.</p>'],
    ['@media print { p { font-size: 9pt } }', '<p>Copy.</p>'],
  ];
  for (const [css, body] of cases) assert.deepEqual(html(css, body).findings, [], css);
});

test('body-text-16: interface text, code and hidden text are not body text', () => {
  const css = 'button, nav a, code, pre, .hint, .gone, p small { font-size: 13px } .gone { display: none }';
  const body = `<nav><ul><li><a href="/">Home</a></li></ul></nav><button>Save changes</button><p>Copy with <code>inline code</code>.</p>
    <pre>const a = 1;</pre><span class="hint">Two words</span><p>Copy. <small>Fine print</small></p><p class="gone">Hidden copy.</p><p hidden style="font-size:10px">Also hidden.</p>
    <template><p style="font-size:10px">Inert copy.</p></template>`;
  assert.deepEqual(html(css, body).findings, []);
});

test('body-text-16: a size that only fails on the phone is reported at 360px alone', () => {
  const result = html('p { font-size: 4vw }', '<p>Copy.</p>');
  const found = result.findings.filter((f) => f.rule === 'body-text-16');
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].at, ['360px']);
  assert.match(found[0].detail, /14\.4px/);
  assert.match(renderMarkdown(result), /\(at 360px\)/);
});

test('body-text-16: media queries are evaluated per viewport', () => {
  const desktop = html('p { font-size: 18px } @media (width >= 900px) { p { font-size: 13px } }', '<p>Copy.</p>');
  assert.deepEqual(desktop.findings.map((f) => f.at), [['1440px']]);
  const tablet = html('p { font-size: 18px } @media (min-width: 600px) and (max-width: 1000px) { p { font-size: 13px } }', '<p>Copy.</p>');
  assert.deepEqual(tablet.findings.map((f) => f.at), [['768px']]);
  const phone = html('p { font-size: 13px } @media (min-width: 48em) { p { font-size: 18px } }', '<p>Copy.</p>');
  assert.deepEqual(phone.findings.map((f) => f.at), [['360px']]);
});

test('body-text-16: a size the gate cannot resolve is a coverage error', () => {
  assert.deepEqual(errorsOf(html('p { font-size: var(--step-0) }', '<p>Copy.</p>')), ['coverage']);
  assert.deepEqual(errorsOf(html('body { font: caption }', '<p>Copy.</p>')), ['coverage']);
  assert.deepEqual(errorsOf(html('p { font-size: 1lh }', '<p>Copy.</p>')), ['coverage']);
  assert.deepEqual(errorsOf(html('html { font-size: var(--nope) } p { font-size: 1rem }', '<p>Copy.</p>')), ['coverage']);
});

// --- glass-nothing-behind ---------------------------------------------------------------------

test('glass-nothing-behind: fires over flat colour, with or without a prefix', () => {
  const flat = 'body { font-size: 17px; background: #0b1020 }';
  for (const prop of ['backdrop-filter', '-webkit-backdrop-filter']) {
    const result = html(`${flat} .pane { background: rgba(255,255,255,.08); ${prop}: blur(20px) }`, COPY);
    assert.deepEqual(errorsOf(result), ['glass-nothing-behind'], prop);
    assert.match(details(result, 'glass-nothing-behind'), /nothing behind/);
  }
});

test('glass-nothing-behind: fires when the pane paints over its own blur', () => {
  for (const fill of ['#1b1f2e', 'rgb(27 31 46)', 'white', 'rgb(27 31 46 / 100%)', 'color-mix(in srgb, #111, #333)']) {
    const result = html(`${SKY} .pane { background: ${fill}; backdrop-filter: blur(20px) }`, COPY);
    assert.deepEqual(errorsOf(result), ['glass-nothing-behind'], fill);
    assert.match(details(result, 'glass-nothing-behind'), /own background is opaque/);
  }
});

test('glass-nothing-behind: passes when something paints behind the pane', () => {
  const flat = 'body { font-size: 17px; background: #0b1020 }';
  const cases = {
    'a gradient on an ancestor': [`${SKY} ${PANE}`, COPY],
    'a quoted url() on an ancestor': [`${flat} .hero { background: url("sky.webp") center / cover } ${PANE}`, `<div class="hero">${COPY}</div>`],
    'background-image longhand': [`${flat} .hero { background-image: image-set("sky.avif" 1x) } ${PANE}`, `<div class="hero">${COPY}</div>`],
    'a positioned image layer before it': [`${flat} .sky { position: fixed; inset: 0 } ${PANE}`, `<img class="sky" src="sky.webp" alt="">${COPY}`],
    'a layer inside a positioned wrapper': [`${flat} .bg { position: absolute; inset: 0 } ${PANE}`, `<div class="bg"><video src="loop.mp4"></video></div>${COPY}`],
    'an overlay on an image': [`${flat} .cap { position: absolute; bottom: 0; backdrop-filter: blur(8px); background: rgb(0 0 0 / .3) }`, '<figure><img src="a.webp" alt="A"><figcaption class="cap">A caption line.</figcaption></figure>'],
    'content inside an overlay': [`${flat} .over { position: absolute; inset: 0 } ${PANE}`, `<section><img src="a.webp" alt=""><div class="over">${COPY}</div></section>`],
    'a shared grid cell': [`${flat} .stack > * { grid-area: 1 / 1 } ${PANE}`, `<div class="stack"><canvas></canvas>${COPY}</div>`],
    'a sticky bar': [`${flat} header { position: sticky; top: 0; backdrop-filter: blur(12px); background: rgb(11 16 32 / .7) }`, '<header><a href="/">Home</a></header><p>Copy.</p>'],
    'a dialog': [`${flat} dialog { backdrop-filter: blur(12px); background: rgb(11 16 32 / .7) } dialog::backdrop { backdrop-filter: blur(4px) }`, '<dialog open><p>Copy.</p></dialog>'],
    'the filter switched off': [`${flat} .pane { backdrop-filter: none }`, COPY],
    'a layer inside an opaque wrapper': [`${SKY} .wrap { background: #111; position: relative } .sky { position: absolute; inset: 0 } ${PANE}`, `<div class="wrap"><img class="sky" src="s.webp" alt="">${COPY}</div>`],
    'a hidden pane': [`${flat} ${PANE} .pane { display: none }`, COPY],
  };
  for (const [name, [css, body]] of Object.entries(cases)) {
    const result = html(css, body);
    assert.deepEqual(result.findings, [], `${name}: ${JSON.stringify(result.findings.map((f) => f.detail))}`);
  }
});

test('glass-nothing-behind: an opaque wrapper walls off whatever is painted outside it', () => {
  const walled = html(`${SKY} .wrap { background: #111 } ${PANE}`, `<div class="wrap">${COPY}</div>`);
  assert.deepEqual(errorsOf(walled), ['glass-nothing-behind']);
  const outside = html(`body { font-size: 17px } .sky { position: fixed; inset: 0 } .wrap { background: #111 } ${PANE}`, `<img class="sky" src="s.webp" alt=""><div class="wrap">${COPY}</div>`);
  assert.deepEqual(errorsOf(outside), ['glass-nothing-behind']);
});

test('glass-nothing-behind: an unreadable blur or fill is a coverage error', () => {
  assert.deepEqual(errorsOf(html(`${SKY} .pane { backdrop-filter: blur(var(--nope)) }`, COPY)), ['coverage']);
  assert.deepEqual(errorsOf(html(`${SKY} .pane { background: var(--nope); backdrop-filter: blur(8px) }`, COPY)), ['coverage']);
  assert.deepEqual(errorsOf(html(`${SKY} .pane { background-color: currentColor; backdrop-filter: blur(8px) }`, COPY)), ['coverage']);
});

// --- coverage ---------------------------------------------------------------------------------

test('coverage: every stylesheet the page links must be readable', () => {
  const link = (href) => page(SKY, '<p>Copy.</p>', `<link rel="stylesheet" href="${href}">`);
  const blocked = {
    'https://cdn.example.com/site.css': /is remote/,
    '//cdn.example.com/site.css': /is remote/,
    'missing.css': /was not found/,
    '/assets/site.css': /root-relative/,
    'data:text/css,p{font-size:10px}': /data: URL/,
    '../secrets.txt': /not a \.css file/,
  };
  for (const [href, why] of Object.entries(blocked)) {
    const result = gate({ 'index.html': link(href) });
    assert.deepEqual(errorsOf(result), ['coverage'], href);
    assert.match(details(result, 'coverage'), why);
  }
});

test('coverage: linked and imported stylesheets are followed and judged', () => {
  const files = {
    'index.html': page(SKY, '<p>Copy.</p>', '<link rel="stylesheet" href="css/site.css?v=3">'),
    'css/site.css': '@import "type.css"; @import url(tokens.css) screen;',
    'css/type.css': 'p { font-size: 13px }',
    'css/tokens.css': '.shout { text-transform: uppercase }',
  };
  const result = gate(files);
  assert.deepEqual(errorsOf(result).sort(), ['body-text-16', 'no-uppercase']);
  assert.ok(result.findings.every((f) => /css\/(type|tokens)\.css$/.test(f.file)));
  assert.equal(result.viaPages, 3);
  assert.deepEqual(result.stylesheets, []);
});

test('coverage: a page cannot make the gate touch a network share or another drive', () => {
  const touched = [];
  for (const href of ['\\\\evil.example\\share\\x.css', '%5C%5Cevil.example%5Cshare%5Cx.css', '/\\evil.example/x.css', '%2F%2Fevil.example/share/x.css', 'C%3A/other/x.css']) {
    for (const via of [`<link rel="stylesheet" href="${href}">`, `<style>@import url("${href.replaceAll('\\', '\\\\')}");</style>`]) {
      const io = memory({ 'index.html': page(`${SKY} ${PANE}`, COPY, via) });
      const isFile = io.isFile;
      io.isFile = (path) => { touched.push(path); return isFile(path); };
      const result = runGate([resolve(SITE, 'index.html')], { io, root: SITE });
      assert.match(details(result, 'coverage'), /network or drive path/, `${href} via ${via}`);
    }
  }
  assert.deepEqual(touched.filter((p) => /evil|other/.test(p)), []);
});

test('coverage: --root resolves root-relative stylesheets', () => {
  const files = { 'out/blog/index.html': page(SKY, '<p>Copy.</p>', '<link rel="stylesheet" href="/_next/static/css/app.css">'),
    'out/_next/static/css/app.css': 'p { font-size: 12px }' };
  const result = gate(files, ['out/blog/index.html'], { root: resolve(SITE, 'out') });
  assert.deepEqual(errorsOf(result), ['body-text-16']);
});

test('coverage: a font host is noted, an import loop ends, a remote import is refused', () => {
  const fonts = gate({ 'index.html': page(SKY, '<p>Copy.</p>', '<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">') });
  assert.equal(fonts.pass, true);
  assert.match(fonts.notes.join(' '), /fonts\.googleapis\.com noted, not read/);
  const late = gate({ 'index.html': page(SKY, '<p>Copy.</p>', '<link rel="preload" as="style" href="late.css" onload="this.rel=\'stylesheet\'">'), 'late.css': 'p { font-size: 12px }' });
  assert.deepEqual(errorsOf(late), ['body-text-16']);
  const loop = gate({ 'index.html': page(SKY, '<p>Copy.</p>', '<link rel="stylesheet" href="a.css">'), 'a.css': '@import "b.css";', 'b.css': '@import "a.css"; p { color: red }' });
  assert.deepEqual(loop.findings, []);
  const remote = gate({ 'index.html': page(SKY, '<p>Copy.</p>', '<link rel="stylesheet" href="a.css">'), 'a.css': '@import url("https://example.com/x.css");' });
  assert.deepEqual(errorsOf(remote), ['coverage']);
});

test('coverage: text the gate cannot finish reading fails', () => {
  const broken = {
    'an unterminated CSS comment': page(`${SKY} /* never closed`, '<p>Copy.</p>'),
    'an unclosed CSS block': page(`${SKY} p { color: red`, '<p>Copy.</p>'),
    'an unterminated CSS string': page(`${SKY} p::after { content: "open\n }`, '<p>Copy.</p>'),
    'an unterminated HTML comment': page(SKY, '<p>Copy.</p><!-- never closed'),
    'an unclosed tag': '<html><body><p>Copy.</p><div class="x"',
    'an unclosed attribute quote': page(SKY, '<p class="x>Copy.</p>'),
    'an unclosed style element': '<html><body><p>Copy.</p><style>p { color: red }',
  };
  for (const [name, text] of Object.entries(broken)) {
    assert.ok(errorsOf(gate({ 'index.html': text })).includes('coverage'), name);
  }
});

test('coverage: CSS written in the browser, an empty shell and shadow markup fail', () => {
  const tailwind = gate({ 'index.html': page(SKY, '<p class="md:uppercase">Copy.</p>', '<script src="https://cdn.tailwindcss.com"></script>') });
  assert.deepEqual(errorsOf(tailwind).sort(), ['coverage', 'no-uppercase']);
  const shell = gate({ 'index.html': page(SKY, '<div id="root"></div><script src="app.js"></script>') });
  assert.match(details(shell, 'coverage'), /no text until a script runs/);
  const shadow = gate({ 'index.html': page(SKY, '<div><template shadowrootmode="open"><p>Copy.</p></template></div>') });
  assert.match(details(shadow, 'coverage'), /shadow root/);
  const base = gate({ 'index.html': page(SKY, '<p>Copy.</p>', '<base href="https://example.com/">') });
  assert.match(details(base, 'coverage'), /base href/);
});

test('coverage: a selector, condition or at-rule the gate cannot evaluate fails only when it guards a judged property', () => {
  const guarded = {
    ':has()': 'section:has(img) p { font-size: 12px }',
    '@container': '@container (min-width: 400px) { p { font-size: 12px } }',
    'an unknown media feature': '@media (min-resolution: 2dppx) { p { font-size: 12px } }',
    'unbuilt Tailwind': '.btn { @apply uppercase tracking-widest; }',
    ':lang()': 'p:lang(de) { letter-spacing: 1px }',
  };
  for (const [name, css] of Object.entries(guarded)) assert.deepEqual(errorsOf(html(`${SKY} ${css}`, '<p>Copy.</p>')), ['coverage'], name);
  const harmless = 'section:has(img) { color: red } @container (min-width: 400px) { p { margin: 0 } } @media (min-resolution: 2dppx) { p { color: blue } }';
  assert.deepEqual(html(`${SKY} ${harmless}`, '<p>Copy.</p>').findings, []);
});

test('coverage: a file that is not HTML or CSS, or does not exist, fails', () => {
  const result = gate({ 'app/page.tsx': 'export default function Page() {}' }, ['app/page.tsx', 'nope.html']);
  assert.deepEqual(errorsOf(result), ['coverage', 'coverage']);
});

test('scripts are counted in a note, and the page they sit on is still judged', () => {
  const result = html('p { font-size: 12px }', '<p>Copy.</p><script>document.title = "x < y </p>";</script>');
  assert.deepEqual(errorsOf(result), ['body-text-16']);
  assert.match(result.notes.join(' '), /1 script\(s\) not run/);
});

// --- a stylesheet without its page ------------------------------------------------------------

test('stylesheet alone: judges html, body and bare prose selectors, and names what it cannot', () => {
  const css = (text) => gate({ 'site.css': text }, ['site.css']);
  assert.deepEqual(errorsOf(css('body { font: 14px/1.5 Inter }')), ['body-text-16']);
  assert.deepEqual(errorsOf(css('html { font-size: 62.5% } body { font-size: 1.4rem }')), ['body-text-16']);
  assert.deepEqual(errorsOf(css(':root { font-size: 14px }')), ['body-text-16']);
  assert.deepEqual(errorsOf(css('article p { font-size: .8em }')), ['body-text-16']);
  assert.deepEqual(css('html { font-size: 62.5% } body { font-size: 1.6rem } p { font-size: 1em }').findings, []);
  assert.deepEqual(errorsOf(css('.eyebrow { letter-spacing: .12em }')), ['tracked-label']);
  assert.deepEqual(errorsOf(css('h2::before { content: "Features" }')), ['label-above-heading']);
  assert.deepEqual(errorsOf(css('.x { text-transform: uppercase }')), ['no-uppercase']);
  const small = css('.caption { font-size: 12px } .nav a { letter-spacing: .02em }');
  assert.equal(small.pass, true);
  assert.deepEqual(small.findings.map((f) => f.rule).sort(), ['small-text', 'tracked-text']);
  assert.match(renderMarkdown(small), /No page was gated/);
});

test('stylesheet alone: glass that depends on the page is a coverage error, never a pass', () => {
  const css = (text) => gate({ 'site.css': text }, ['site.css']);
  const unknown = css('.pane { background: rgb(255 255 255 / .08); backdrop-filter: blur(20px) }');
  assert.deepEqual(errorsOf(unknown), ['coverage']);
  assert.match(details(unknown, 'coverage'), /run the gate on the HTML/);
  assert.deepEqual(errorsOf(css('.pane { background: #111; backdrop-filter: blur(20px) }')), ['glass-nothing-behind']);
  assert.deepEqual(css('.bar { position: sticky; backdrop-filter: blur(20px) } dialog::backdrop { backdrop-filter: blur(4px) } .off { backdrop-filter: none }').findings, []);
});

// --- the readers ------------------------------------------------------------------------------

test('css: the tokenizer reads escapes, urls, numbers and never looks inside strings or comments', () => {
  const { tokens, issues } = tokenize('a\\:b { width: calc(1.5e1px + -.5em); background: url( a b.png ) url("c.png"); content: "} /* " } /* { */');
  assert.deepEqual(issues, []);
  assert.equal(tokens[0].value, 'a:b');
  assert.deepEqual(tokens.filter((t) => t.type === 'num').map((t) => `${t.value}${t.unit}`), ['15px', '-0.5em']);
  assert.deepEqual(tokens.filter((t) => t.type === 'url').map((t) => t.value), ['a b.png']);
  assert.equal(tokens.filter((t) => t.type === '{').length, 1);
  assert.equal(tokenize('.\\31 0 { }').tokens[1].value, '10');
});

test('css: the parser keeps nested rules, custom property blocks, !important and at-rules apart', () => {
  const { rules, issues } = parseCss('.a { --shape: { x: 1 }; color: red !important; &:hover { color: blue } .b & { top: 0 } @media (min-width: 1px) { left: 0 } } @font-face { font-family: X }');
  assert.deepEqual(issues, []);
  const [a, face] = rules;
  assert.deepEqual(a.decls.map((d) => [d.prop, stringify(d.value), d.important]), [['--shape', '{ x: 1 }', false], ['color', 'red', true]]);
  assert.deepEqual(a.rules.map((r) => (r.type === 'style' ? stringify(r.selector) : `@${r.name}`)), ['&:hover', '.b &', '@media']);
  assert.equal(a.rules[2].decls[0].prop, 'left');
  assert.equal(face.name, 'font-face');
  assert.deepEqual(parseCss('color: red; top: 0', { inline: true }).decls.map((d) => d.prop), ['color', 'top']);
});

test('html: the tree builder applies implied end tags, raw text and void elements', () => {
  const { root, issues } = parseHtml('<p>One<p>Two<div>Three</div><ul><li>A<li>B<ul><li>C</ul></ul><br><img src=x><script>if (a < b) "</p>"</script><svg><path d="M0"/><g><rect/></g></svg><p>&amp; &#169; &hellip;');
  assert.deepEqual(issues, []);
  const body = root.children.find((c) => c.tag === 'body');
  assert.deepEqual(body.children.filter((c) => c.tag).map((c) => c.tag), ['p', 'p', 'div', 'ul', 'br', 'img', 'script', 'svg', 'p']);
  const list = body.children.find((c) => c.tag === 'ul');
  assert.deepEqual(list.children.map((c) => c.tag), ['li', 'li']);
  assert.equal(allText(list), 'A B C');
  assert.equal(ownText(list.children[1]), 'B');
  assert.deepEqual(body.children.find((c) => c.tag === 'svg').children.map((c) => c.tag), ['path', 'g']);
  assert.equal(allText(body.children.at(-1)), '& © …');
});

test('selectors: matching follows combinators, structure, attributes and logic', () => {
  const { elements } = parseHtml('<main id="m"><section class="a b"><h2 data-kind="lead-in">T</h2><p>1</p><p class="x">2</p><p lang="en-GB">3</p></section><aside><p>4</p></aside></main>');
  const find = (selector) => {
    const { selectors, unsupported } = parseSelectorList(tokenize(selector).tokens);
    assert.deepEqual(unsupported, [], selector);
    return elements.filter((el) => selectors.some((s) => matches(el, s))).map((el) => allText(el)).join(',');
  };
  assert.equal(find('section > p'), '1,2,3');
  assert.equal(find('h2 + p'), '1');
  assert.equal(find('h2 ~ p'), '1,2,3');
  assert.equal(find('#m .a.b p:nth-child(2n+1)'), '2');
  assert.equal(find('p:nth-of-type(odd)'), '1,3,4');
  assert.equal(find('p:last-child, p:only-child'), '3,4');
  assert.equal(find('p:not(.x):not(:first-of-type)'), '3');
  assert.equal(find(':is(section, aside) > p:first-of-type'), '1,4');
  assert.equal(find('[data-kind^="lead"], [lang|=en], [class~=x]'), 'T,2,3');
  assert.equal(find('p:hover'), '1,2,3,4');
  assert.equal(find('main p:where(.x)'), '2');
  const { selectors } = parseSelectorList(tokenize('#m .a p:not(.x)::before, :where(#m) p').tokens);
  assert.deepEqual(selectors.map((s) => s.specificity), [[1, 2, 2], [0, 0, 1]]);
  assert.equal(selectors[0].pseudoElement, 'before');
  assert.deepEqual(parseSelectorList(tokenize('a:has(b), c:lang(de), d||e').tokens).unsupported.length, 4);
});

test('values: lengths, colours, custom properties and media queries', () => {
  const ctx = { em: 20, rem: 10, pct: 20, vw: 360, vh: 800 };
  const px = (text) => evalLength(tokenize(text).tokens, ctx)?.px ?? null;
  assert.equal(px('1.5em'), 30);
  assert.equal(px('2rem'), 20);
  assert.equal(px('50%'), 10);
  assert.equal(px('12pt'), 16);
  assert.equal(px('calc(1rem + 2 * (4px - 1px))'), 16);
  assert.equal(px('clamp(14px, 5vw, 22px)'), 18);
  assert.equal(px('min(10px, 2vw, 1em)'), 7.2);
  assert.equal(px('max(1px, calc(100vh / 100))'), 8);
  assert.equal(px('0'), 0);
  for (const bad of ['12', '1lh', 'calc(1px + 1)', 'calc(1px * 1px)', 'calc(1px / 0)', 'env(safe-area-inset-top)', 'auto']) assert.equal(px(bad), null, bad);
  assert.equal(evalLength(tokenize('1em').tokens, ctx).relative, true);
  assert.equal(evalLength(tokenize('1rem').tokens, ctx).relative, false);

  const alpha = (text) => alphaOf(tokenize(text).tokens);
  assert.deepEqual(['#fff', '#ffff', '#ffffff80', 'red', 'transparent', 'rgba(0,0,0,.4)', 'rgb(0 0 0 / 40%)', 'hsl(0 0% 0%)', 'oklch(0.5 0.1 20 / .2)',
    'color-mix(in srgb, white 10%, transparent)', 'currentColor'].map((c) => (alpha(c) === null ? null : Number(alpha(c).toFixed(2)))),
  [1, 1, 0.5, 1, 0, 0.4, 0.4, 1, 0.2, 0, null]);
  assert.deepEqual(readBackground(tokenize('#0b1020 url("a.png") center / cover no-repeat').tokens, true), { image: true, alpha: 1 });
  assert.deepEqual(readBackground(tokenize('linear-gradient(red, blue), rgb(0 0 0 / .5)').tokens, true), { image: true, alpha: 0.5 });
  assert.deepEqual(readBackground(tokenize('none').tokens, true), { image: false, alpha: 0 });

  const vars = { '--a': tokenize('var(--b)').tokens, '--b': tokenize('4px').tokens, '--loop': tokenize('var(--loop)').tokens };
  const sub = (text) => { const out = substituteVars(tokenize(text).tokens, (name) => vars[name] ?? null); return out && stringify(out); };
  assert.equal(sub('calc(var(--a) * 2)'), 'calc(4px * 2)');
  assert.equal(sub('var(--missing, var(--b))'), '4px');
  assert.equal(sub('var(--missing)'), null);
  assert.equal(sub('var(--loop)'), null);

  const phone = { w: 360, h: 800, hover: false };
  const media = (text) => evalMedia(tokenize(text).tokens, phone);
  assert.equal(media('screen and (min-width: 20em)'), true);
  assert.equal(media('(min-width: 600px)'), false);
  assert.equal(media('(400px <= width < 900px)'), false);
  assert.equal(media('(width <= 360px) and (orientation: portrait)'), true);
  assert.equal(media('print, (max-width: 400px)'), true);
  assert.equal(media('not all'), false);
  assert.equal(media('(hover: hover) and (pointer: fine)'), false);
  assert.equal(media('(prefers-reduced-motion: reduce)'), false);
  assert.equal(media('(min-resolution: 2dppx)'), null);
  assert.equal(media('(min-resolution: 2dppx) and (min-width: 600px)'), false);
  assert.equal(media('(min-resolution: 2dppx) or (max-width: 600px)'), true);
});

// --- the command line -------------------------------------------------------------------------

test('cli: exit codes, usage and JSON', () => {
  assert.equal(main([]), 2);
  assert.equal(main(['--bogus']), 2);
  const run = spawnSync(process.execPath, [GATE, EXAMPLES, '--json'], { encoding: 'utf8' });
  assert.ok(run.status === 0 || run.status === 1, run.stderr);
  const result = JSON.parse(run.stdout);
  assert.equal(result.pages.length, 2);
  assert.equal(result.pass, run.status === 0);
  assert.deepEqual(errorsOf(result).filter((rule) => rule === 'coverage'), [], 'the shipped examples must be fully readable');
  const none = spawnSync(process.execPath, [GATE, fileURLToPath(new URL('../agents', import.meta.url))], { encoding: 'utf8' });
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no \.html or \.css file/);
});
