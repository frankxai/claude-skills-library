#!/usr/bin/env node
// Page gate: the Starlight living design rules a page must meet before it is published.
// Model-free, static, dependency-free. Exits 1 on any error-level finding.
//
//   node page-gate.mjs <file.html | file.css | dir | https://page>... [--root <site root>] [--off <rule,rule>] [--json]
//
// Rules, judged on computed styles at 360px, 768px and 1440px:
//   no-uppercase          text-transform: uppercase or a small-caps variant, anywhere in the CSS
//   caps-text             copy typed in capitals in the markup
//   tracked-label         positive letter-spacing on a label (warn `tracked-text` elsewhere)
//   label-above-heading   a label element, or CSS-generated text, directly above a heading
//   body-text-16          body text that computes under 16px
//   glass-nothing-behind  backdrop-filter on a pane with an opaque fill or only flat colour behind
//   coverage              anything the gate could not read, follow, match or resolve
//
// The page is read the way a browser would read it: a CSS tokenizer and block parser, an HTML
// tree builder, a selector matcher and a cascade (lib/page-*.mjs). PASS means every rule held
// AND every stylesheet was read AND every guarded selector, condition and value was resolved.
//
// Documented limits: scripts are not run, so markup and styles they add are outside the gate
// (a page whose body is empty until a script runs is a coverage error). A stylesheet gated
// without its page is judged on html, body and bare prose selectors only. Layout is not
// computed: "behind" means an ancestor that paints, a positioned layer earlier in the document,
// a shared grid cell, or a pinned or top-layer pane.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, dirname, relative, extname } from 'node:path';
import { parseCss, tokenize, lineIndex, stringify, trim } from '../lib/page-css.mjs';
import { parseHtml, allText, wordsOf, describe, linksStylesheet } from '../lib/page-html.mjs';
import { flatten, computeStyles, layerName, VIEWPORTS } from '../lib/page-cascade.mjs';
import { withStates } from '../lib/page-select.mjs';
import { decodeText } from '../lib/page-text.mjs';
import { isMain } from '../lib/page-main.mjs';
import { fetchPage, isWeb } from '../lib/page-fetch.mjs';
import { readConfig, CONFIG_NAME } from '../lib/page-config.mjs';
import { checkDeclarations, checkSelectors, checkPage, checkStylesheet } from '../lib/page-rules.mjs';

const PAGE_EXT = new Set(['.html', '.htm']);
const SHEET_EXT = new Set(['.css']);
const SKIP_DIRS = new Set(['node_modules', 'dist-ssr', 'coverage']);
// Stylesheets from these hosts carry @font-face only; they are noted, not read.
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.bunny.net', 'use.typekit.net', 'api.fontshare.com', 'rsms.me']);
const CSS_AT_RUNTIME = /cdn\.tailwindcss\.com|@tailwindcss\/browser|@unocss\/runtime|\btwind\b/i;
const IMPORT_DEPTH = 8;
const WHEN_ENGAGED = ' (once something is hovered, focused, checked or open)';
export const RULES = ['no-uppercase', 'caps-text', 'tracked-label', 'label-above-heading', 'body-text-16', 'glass-nothing-behind', 'coverage'];
const ADVISORY = ['tracked-text', 'small-text'];
export const FIXES = {
  'no-uppercase': 'Take out the declaration or utility class and write the copy in sentence case.',
  'caps-text': 'Retype the copy in sentence case. Short acronyms are fine.',
  'tracked-label': 'Remove the positive letter-spacing. Use weight or colour to set the label apart.',
  'label-above-heading': 'Move the label into the heading or the sentence under it, or cut it.',
  'body-text-16': 'Raise the text to 1rem or more. If it matters less, move it or cut it.',
  'glass-nothing-behind': 'Paint a gradient or an image behind the pane and make its fill translucent, or drop the blur.',
  coverage: 'Give the gate something it can read: a local stylesheet, a built page, or a plain value.',
};

const shown = (file) => (isWeb(file) ? file : relative(process.cwd(), file) || file).split('\\').join('/');
const key = (file) => (isWeb(file) ? file : process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file));

function collector() {
  const found = new Map();
  // `engaged` marks a finding from the pass with every state on. One the page also has at rest is
  // already listed; one it only has then says so.
  const add = ({ by, ...finding }, viewport, engaged = false) => {
    const id = [finding.rule, finding.level, finding.file, finding.line, by ?? finding.detail].join('\u0001');
    if (engaged && found.has(id)) return;
    const entry = engaged ? `${id}\u0001engaged` : id;
    if (!found.has(entry)) found.set(entry, { ...finding, detail: finding.detail + (engaged ? WHEN_ENGAGED : ''), at: [] });
    if (viewport && !found.get(entry).at.includes(viewport)) found.get(entry).at.push(viewport);
  };
  return { add, list: () => [...found.values()] };
}

function resolveReference(ctx, href, fromFile) {
  const clean = href.trim();
  if (isWeb(fromFile)) {
    let target;
    try { target = new URL(clean, fromFile); } catch { return { blocked: 'is not a URL the gate can resolve' }; }
    if (FONT_HOSTS.has(target.hostname)) return { font: target.hostname };
    target.hash = '';
    if (ctx.web.failed.has(target.href)) return { blocked: ctx.web.failed.get(target.href) };
    const path = ctx.web.finalOf.get(target.href);
    return ctx.web.files.has(path) ? { path } : { blocked: 'was not fetched' };
  }
  if (/^(?:https?:)?\/\//i.test(clean)) {
    let host = clean;
    try { host = new URL(clean.startsWith('//') ? `https:${clean}` : clean).hostname; } catch { /* keep the raw reference */ }
    return FONT_HOSTS.has(host) ? { font: host } : { blocked: `is remote (${host}); save it beside the page so the gate can read it` };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) return { blocked: `uses a ${clean.split(':')[0]}: URL the gate does not read` };
  let path = clean.split(/[?#]/)[0];
  try { path = decodeURIComponent(path); } catch { /* keep the raw path */ }
  if (path.startsWith('/')) {
    if (!ctx.root) return { blocked: 'is root-relative; pass --root <site root> so the gate can find it' };
    path = join(ctx.root, path);
  } else path = resolve(dirname(fromFile), path);
  // Only .css is read as a stylesheet, so a page cannot point the gate at an arbitrary file.
  if (!SHEET_EXT.has(extname(path).toLowerCase())) return { blocked: 'is not a .css file' };
  if (!ctx.io.isFile(path)) return { blocked: `was not found at ${shown(path)}` };
  return { path };
}

// The target of an @import prelude, and what it puts the sheet under: a layer, conditions, or both.
function importTarget(prelude) {
  const items = trim(prelude);
  const first = items[0];
  let href = null;
  let rest = items.slice(1);
  if (first?.type === 'string' || first?.type === 'url') href = first.value;
  else if (first?.type === 'function' && first.value === 'url') {
    href = items.find((t) => t.type === 'string')?.value ?? null;
    rest = items.slice(items.findIndex((t) => t.type === ')') + 1);
  }
  const media = [];
  const parts = {};
  let into = null;
  let depth = 0;
  for (const t of rest) {
    if (into) {
      depth += t.type === 'function' || t.type === '(' ? 1 : t.type === ')' ? -1 : 0;
      if (depth) into.push(t); else into = null;
    } else if (t.type === 'function' && ['layer', 'supports'].includes(t.value.toLowerCase())) {
      into = [];
      parts[t.value.toLowerCase()] = into;
      depth = 1;
    } else if (t.type === 'ident' && t.value.toLowerCase() === 'layer') parts.layer = [];
    else media.push(t);
  }
  const under = [];
  if (trim(media).length) under.push({ kind: 'media', tokens: trim(media) });
  if (parts.supports) under.push({ kind: 'supports', tokens: parts.supports });
  if (parts.layer) under.push({ kind: 'layer', name: layerName(stringify(parts.layer)) });
  return { href, under };
}

function loadSheet(ctx, { file, text, lineBase = 0, context = [], depth = 0 }) {
  const parsed = parseCss(text);
  const lineOf = lineIndex(text);
  const line = (pos) => lineBase + lineOf(pos);
  const name = shown(file);
  for (const issue of parsed.issues) {
    ctx.add({ rule: 'coverage', level: 'error', file: name, line: line(issue.pos), detail: `the stylesheet could not be read to the end: ${issue.message}` });
  }
  const sheets = [];
  for (const node of parsed.rules) {
    // Names layers ahead of the imports that fill them, so it has to keep its place.
    if (node.type === 'at' && node.name === 'layer' && !node.block) { sheets.push({ file: name, rules: [node], line, context }); continue; }
    if (node.type === 'at' && node.name === 'charset') continue;
    // A browser ignores an @import that follows any other rule.
    if (node.type !== 'at' || node.name !== 'import') break;
    const target = importTarget(node.prelude);
    const fail = (why) => ctx.add({ rule: 'coverage', level: 'error', file: name, line: line(node.pos), detail: `@import ${target.href ?? ''} ${why}` });
    if (!target.href) { fail('has no readable target'); continue; }
    const ref = resolveReference(ctx, target.href, file);
    if (ref.font) ctx.notes.add(`font stylesheet from ${ref.font} noted, not read`);
    else if (ref.blocked) fail(ref.blocked);
    else sheets.push(...loadFile(ctx, ref.path, [...context, ...target.under], depth + 1, fail));
  }
  sheets.push({ file: name, rules: parsed.rules, line, context });
  return sheets;
}

// The text of a file, or null after `fail` has said why it cannot be read.
function readText(ctx, path, fail) {
  try { return ctx.io.read(path); } catch (error) { fail(error.message); return null; }
}

function loadFile(ctx, path, context, depth, fail) {
  if (ctx.importing.has(key(path))) return [];
  if (depth > IMPORT_DEPTH) { fail(`is nested more than ${IMPORT_DEPTH} imports deep`); return []; }
  ctx.loaded.add(key(path));
  const text = readText(ctx, path, fail);
  if (text === null) return [];
  ctx.importing.add(key(path));
  const sheets = loadSheet(ctx, { file: path, text, context, depth });
  ctx.importing.delete(key(path));
  return sheets;
}

function readPageSources(ctx, page, text) {
  const sheets = [];
  const inline = new Map();
  const declarations = [];
  const scripts = { count: 0, generator: null };
  const coverage = (el, detail) => ctx.add({ rule: 'coverage', level: 'error', file: page.file, line: page.line(el.pos), detail });
  const contextOf = (el) => (el.attrs.media?.trim() ? [{ kind: 'media', tokens: tokenize(el.attrs.media).tokens }] : []);

  for (const el of page.elements) {
    if (el.inert) continue;
    if (el.tag === 'base' && el.attrs.href) coverage(el, '<base href> moves every relative URL; the gate does not follow it');
    if (el.tag === 'template' && (el.attrs.shadowrootmode ?? el.attrs.shadowroot) !== undefined) coverage(el, 'a declarative shadow root renders markup the gate does not read');
    if (el.tag === 'style' && ['', 'text/css'].includes((el.attrs.type ?? '').trim().toLowerCase()) && el.children[0]) {
      const body = el.children[0];
      sheets.push(...loadSheet(ctx, { file: page.path, text: body.text, lineBase: page.line(body.pos) - 1, context: contextOf(el) }));
    }
    if (linksStylesheet(el)) {
      const ref = resolveReference(ctx, el.attrs.href, page.path);
      const fail = (why) => coverage(el, `stylesheet ${el.attrs.href} ${why}`);
      if (ref.font) ctx.notes.add(`font stylesheet from ${ref.font} noted, not read`);
      else if (ref.blocked) fail(ref.blocked);
      else sheets.push(...loadFile(ctx, ref.path, contextOf(el), 0, fail));
    }
    if (el.tag === 'iframe' && el.attrs.src) ctx.notes.add(`${page.file}: <iframe src="${el.attrs.src}"> is a separate page; gate it on its own`);
    if (el.tag === 'script') {
      scripts.count += 1;
      const match = CSS_AT_RUNTIME.exec(`${el.attrs.src ?? ''} ${el.children[0]?.text.slice(0, 2000) ?? ''}`);
      if (match) scripts.generator = { el, name: match[0] };
    }
    if (el.attrs.style?.trim()) {
      const parsed = parseCss(el.attrs.style, { inline: true });
      if (parsed.issues.length) coverage(el, `the style attribute of ${describe(el)} could not be read to the end`);
      const source = { file: page.file, line: page.line(el.pos), selector: `${describe(el)} style attribute` };
      inline.set(el, parsed.decls.map((decl) => ({ decl, source })));
      for (const decl of parsed.decls) declarations.push({ decl, selectorText: source.selector, file: source.file, line: source.line, at: [] });
    }
  }
  return { sheets, inline, declarations, scripts, text };
}

function gatePage(ctx, path) {
  const text = readText(ctx, path, (why) => ctx.add({ rule: 'coverage', level: 'error', file: shown(path), line: 1, detail: `the page ${why}` }));
  if (text === null) return;
  const { elements, issues } = parseHtml(text);
  const page = { path, file: shown(path), elements, line: lineIndex(text) };
  for (const issue of issues) {
    ctx.add({ rule: 'coverage', level: 'error', file: page.file, line: page.line(issue.pos), detail: `the markup could not be read to the end: ${issue.message}` });
  }
  const sources = readPageSources(ctx, page, text);
  const { flat, declarations, issues: structure } = flatten(sources.sheets);
  for (const issue of structure) ctx.add({ rule: 'coverage', level: 'error', file: issue.file, line: issue.line, detail: issue.message });
  checkDeclarations([...declarations, ...sources.declarations], ctx.add);
  checkSelectors(flat, ctx.add);

  const { count, generator } = sources.scripts;
  const body = elements.find((el) => el.tag === 'body');
  if (generator) {
    ctx.add({ rule: 'coverage', level: 'error', file: page.file, line: page.line(generator.el.pos),
      detail: `${generator.name} writes the page's CSS in the browser, where the gate cannot read it; build the stylesheet and link the file` });
    for (const el of elements) {
      if (!(el.attrs.class ?? '').split(/\s+/).some((name) => name.split(':').pop() === 'uppercase')) continue;
      ctx.add({ rule: 'no-uppercase', level: 'error', file: page.file, line: page.line(el.pos), detail: `${describe(el)} carries the uppercase utility class` });
    }
  }
  if (count && !wordsOf(allText(body)).length) {
    ctx.add({ rule: 'coverage', level: 'error', file: page.file, line: page.line(body.pos), detail: 'the body holds no text until a script runs; gate the rendered or prerendered HTML instead' });
  } else if (count) ctx.notes.add(`${page.file}: ${count} script(s) not run; markup and styles they add are outside the gate`);

  for (const engaged of [false, true]) {
    withStates(engaged, () => {
      for (const vp of VIEWPORTS) {
        const computed = computeStyles(elements, flat, vp, (el) => sources.inline.get(el) ?? []);
        checkPage(page, computed, (finding) => ctx.add(finding, vp.name, engaged));
      }
    });
  }
}

function gateStylesheet(ctx, path) {
  const fail = (why) => ctx.add({ rule: 'coverage', level: 'error', file: shown(path), line: 1, detail: `stylesheet ${why}` });
  const { flat, declarations, issues } = flatten(loadFile(ctx, path, [], 0, fail));
  for (const issue of issues) ctx.add({ rule: 'coverage', level: 'error', file: issue.file, line: issue.line, detail: issue.message });
  checkDeclarations(declarations, ctx.add);
  for (const vp of VIEWPORTS) checkStylesheet(flat, vp, (finding) => ctx.add(finding, vp.name));
}

function walk(io, dir, out) {
  for (const name of io.list(dir).sort()) {
    if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (io.isDir(full)) walk(io, full, out);
    else if (PAGE_EXT.has(extname(name).toLowerCase()) || SHEET_EXT.has(extname(name).toLowerCase())) out.push(full);
  }
  return out;
}

const stat = (path) => { try { return statSync(path); } catch { return null; } };
const DISK = {
  read: (path) => decodeText(readFileSync(path), { kind: SHEET_EXT.has(extname(path).toLowerCase()) ? 'css' : 'html' }).text,
  isFile: (path) => Boolean(stat(path)?.isFile()),
  isDir: (path) => Boolean(stat(path)?.isDirectory()),
  list: (dir) => readdirSync(dir),
};

// targets: files or directories. Pages are gated first; a stylesheet a gated page already
// loaded is covered through that page and is not judged a second time on its own.
// `io` is the file access the gate uses; tests pass an in-memory one.
export function runGate(targets, { root = null, io = DISK, off = [], web = null } = {}) {
  const { add, list } = collector();
  const reader = web ? { ...io, read: (path) => (isWeb(path) ? web.files.get(path) : io.read(path)) } : io;
  const ctx = { add, web, io: reader, root: root && resolve(root), notes: new Set(), loaded: new Set(), importing: new Set() };
  const files = [];
  const webPages = [];
  for (const target of targets) {
    if (isWeb(target)) { webPages.push(target); continue; }
    const full = resolve(target);
    if (io.isDir(full)) walk(io, full, files);
    else if (io.isFile(full)) files.push(full);
    else add({ rule: 'coverage', level: 'error', file: shown(full), line: 1, detail: 'no such file or directory' });
  }
  const pages = files.filter((f) => PAGE_EXT.has(extname(f).toLowerCase()));
  const sheets = files.filter((f) => SHEET_EXT.has(extname(f).toLowerCase()));
  for (const other of files.filter((f) => !pages.includes(f) && !sheets.includes(f))) {
    add({ rule: 'coverage', level: 'error', file: shown(other), line: 1, detail: 'the gate reads .html and .css only; for framework source, gate the built page' });
  }
  for (const page of webPages) {
    const why = web ? web.failed.get(page) : 'is live; call gate(), which fetches it first';
    if (why) add({ rule: 'coverage', level: 'error', file: page, line: 1, detail: `the page ${why}` });
    else gatePage(ctx, web.finalOf.get(page));
  }
  for (const page of pages) gatePage(ctx, page);
  const alone = sheets.filter((f) => !ctx.loaded.has(key(f)));
  for (const sheet of alone) gateStylesheet(ctx, sheet);

  const order = [...RULES, ...ADVISORY];
  const findings = list().filter((f) => !off.includes(f.rule)).map((f) => ({ ...f, fix: FIXES[f.rule] ?? null })).sort((a, b) => order.indexOf(a.rule) - order.indexOf(b.rule) || a.file.localeCompare(b.file) || a.line - b.line);
  const errors = findings.filter((f) => f.level === 'error').length;
  const warns = findings.length - errors;
  return {
    pass: errors === 0, errors, warns,
    off, pages: [...webPages, ...pages].map(shown), stylesheets: alone.map(shown), viaPages: sheets.length - alone.length,
    viewports: VIEWPORTS.map((vp) => vp.name), findings, notes: [...ctx.notes],
  };
}

// Same as runGate, and also reads live pages: every https:// target is fetched with its stylesheets.
export async function gate(targets, options = {}) {
  const web = { files: new Map(), failed: new Map(), finalOf: new Map() };
  const urls = targets.filter(isWeb);
  for (const target of urls) {
    try {
      const got = await fetchPage(target, {
        isFont: (host) => FONT_HOSTS.has(host),
        importsOf: (parsed) => parsed.rules.filter((n) => n.type === 'at' && n.name === 'import')
          .map((n) => importTarget(n.prelude).href).filter(Boolean),
      });
      for (const part of ['files', 'failed', 'finalOf']) for (const [k, v] of got[part]) web[part].set(k, v);
      web.finalOf.set(target, got.page);
    } catch (error) {
      web.failed.set(target, `could not be read: ${error.message}`);
    }
  }
  return runGate(targets, { ...options, web: urls.length ? web : null });
}

export function renderMarkdown(result) {
  const lines = [`# Page gate: ${result.pass ? 'PASS' : 'FAIL'}`, ''];
  lines.push(`Read ${result.pages.length} page(s) and ${result.stylesheets.length} standalone stylesheet(s) at ${result.viewports.join(', ')}.`, '');
  lines.push('| Rule | Result | Findings |', '|---|---|---|');
  for (const rule of RULES) {
    const count = result.findings.filter((f) => f.rule === rule).length;
    lines.push(`| ${rule} | ${result.off.includes(rule) ? 'off' : count ? 'FAIL' : 'ok'} | ${count} |`);
  }
  if (result.findings.length) lines.push('', '## Findings', '');
  for (const f of result.findings) {
    const at = f.at.length && f.at.length < result.viewports.length ? ` (at ${f.at.join(', ')})` : '';
    lines.push(`- ${f.level} \`${f.rule}\` ${f.file}:${f.line}: ${f.detail}${at}`);
  }
  const failing = RULES.filter((rule) => result.findings.some((f) => f.rule === rule));
  if (failing.length) lines.push('', '## How to fix', '', ...failing.map((rule) => `- \`${rule}\`: ${FIXES[rule]}`));
  if (!result.pages.length && result.stylesheets.length) {
    lines.push('', 'No page was gated, so label-above-heading, caps-text and the element side of every other rule were not checked. Run the gate on the HTML before publishing.');
  }
  if (result.notes.length) lines.push('', ...result.notes.map((note) => `Note: ${note}.`));
  lines.push('', `${result.errors} error(s), ${result.warns} warning(s). A static read of markup and CSS: it proves these patterns are absent from what the gate read, never that the page looks right.`);
  return lines.join('\n');
}

export function main(argv) {
  const targets = [];
  let json = false;
  let root = null;
  const off = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--root' && argv[i + 1]) { root = argv[i + 1]; i += 1; } else if (argv[i] === '--off' && argv[i + 1]) {
      off.push(...argv[i + 1].split(',').map((rule) => rule.trim()).filter(Boolean));
      i += 1;
    } else if (argv[i].startsWith('--')) {
      process.stderr.write(`page-gate: unknown option ${argv[i]}\n`);
      return 2;
    } else targets.push(argv[i]);
  }
  try {
    off.push(...readConfig(process.cwd()).off);
  } catch (error) {
    process.stderr.write(`page-gate: ${CONFIG_NAME} could not be used: ${error.message}\n`);
    return 2;
  }
  const refused = off.find((rule) => rule === 'coverage' || ![...RULES, ...ADVISORY].includes(rule));
  if (refused) {
    const why = refused === 'coverage' ? 'coverage stays on; it is what makes PASS mean the page was read' : 'no such rule';
    process.stderr.write(`page-gate: cannot turn off "${refused}": ${why}\n`);
    return 2;
  }
  if (!targets.length) {
    process.stderr.write('usage: page-gate.mjs <file.html | file.css | dir | https://page>... [--root <site root>] [--off <rule,rule>] [--json]\n');
    return 2;
  }
  const report = (result) => {
    if (!result.pages.length && !result.stylesheets.length && !result.findings.length) {
      process.stderr.write('page-gate: no .html or .css file to read\n');
      return 2;
    }
    process.stdout.write(`${json ? JSON.stringify(result, null, 2) : renderMarkdown(result)}\n`);
    return result.pass ? 0 : 1;
  };
  return targets.some(isWeb) ? gate(targets, { root, off }).then(report) : report(runGate(targets, { root, off }));
}

if (isMain(import.meta.url)) {
  // exitCode, not exit(): a long report on a pipe must finish writing.
  process.exitCode = await main(process.argv.slice(2));
}
