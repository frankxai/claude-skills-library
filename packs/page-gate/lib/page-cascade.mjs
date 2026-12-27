// Cascade for the page gate: flattens parsed stylesheets into ordered rules, then computes the
// handful of properties the gate judges for every element at one viewport. Dependency-free.
//
// Honest limits, each reported instead of guessed: a media or container condition it cannot
// evaluate, a selector it cannot match and a value it cannot resolve all surface as coverage
// errors through the `unknown` fields. An @supports condition is taken as met unless it opens
// with `not`.

import { stringify, trim } from './page-css.mjs';
import { parseSelectorList, matches, compareSpecificity } from './page-select.mjs';
import { substituteVars, varNames, evalLength, evalMedia, alphaOf, readBackground, nest } from './page-values.mjs';
import { parentElement } from './page-html.mjs';

export const VIEWPORTS = [
  { name: '360px', w: 360, h: 800, hover: false },
  { name: '768px', w: 768, h: 1024, hover: false },
  { name: '1440px', w: 1440, h: 900, hover: true },
];
export const ROOT_FONT_PX = 16;

const JUDGED = new Set(['font-size', 'font', 'letter-spacing', 'backdrop-filter', '-webkit-backdrop-filter',
  'background', 'background-image', 'background-color', 'position', 'display', 'visibility', 'content', 'grid-area', 'all']);
export const isJudged = (prop) => JUDGED.has(prop) || prop.startsWith('--');

const GROUPING = new Set(['media', 'supports', 'layer', 'container', 'scope', 'starting-style', 'document', '-moz-document']);
// Their blocks hold descriptors or keyframes, never rules that style page elements directly.
const DESCRIPTOR = new Set(['font-face', 'keyframes', '-webkit-keyframes', '-moz-keyframes', 'property', 'page',
  'counter-style', 'font-feature-values', 'font-palette-values', 'view-transition', 'position-try', 'namespace',
  'charset', 'import', 'color-profile']);
// A layer's place is its path in the layer tree, closed by OWN for styles written straight in it:
// they come after every layer nested inside. Styles in no layer sit at [OWN], after all layers.
const OWN = Infinity;
const UNLAYERED = [OWN];
function compareLayers(a, b) {
  const k = a.findIndex((place, i) => place !== b[i]);
  return k < 0 ? 0 : a[k] - b[k];
}

// sheets: [{ file, rules, line(pos), context }]. `context` holds the conditions and layers the sheet
// was imported under, outermost first. Returns flat rules in cascade order, every
// declaration with its context (for checks that need no element), and structural issues.
export function flatten(sheets) {
  const flat = [];
  const declarations = [];
  const issues = [];
  const layerTree = new Map();
  // The path of the layer `names` below the layer `from`; layers are ordered by first mention.
  const layerPath = (from, names) => {
    const path = from.slice(0, -1);
    let level = layerTree;
    for (const place of path) level = [...level.values()][place].inner;
    for (const name of names) {
      if (!level.has(name)) level.set(name, { place: level.size, inner: new Map() });
      path.push(level.get(name).place);
      level = level.get(name).inner;
    }
    return [...path, OWN];
  };

  function record(sheet, decls, selectorText, ctx) {
    for (const decl of decls) {
      declarations.push({ decl, selectorText, file: sheet.file, line: sheet.line(decl.pos), at: ctx.at });
    }
    return decls.filter((d) => isJudged(d.prop));
  }

  function walk(sheet, rules, ctx) {
    for (const node of rules) {
      if (node.type === 'more') {
        const judged = record(sheet, node.decls, ctx.parentText ?? 'a nested rule', ctx);
        if (judged.length && ctx.parents && !ctx.descriptor) {
          flat.push({ selectors: ctx.parents, unsupported: [], selectorText: ctx.parentText, decls: judged,
            file: sheet.file, line: sheet.line(node.pos), conds: ctx.conds, layer: ctx.layer, order: flat.length });
        }
        continue;
      }
      if (node.type === 'style') {
        const selectorText = stringify(node.selector);
        if (ctx.descriptor) { record(sheet,node.decls, selectorText, ctx); continue; }
        const parsed = parseSelectorList(node.selector, ctx.parents);
        const judged = record(sheet,node.decls, selectorText, ctx);
        if (judged.length) {
          flat.push({ selectors: parsed.selectors, unsupported: parsed.unsupported, selectorText, decls: judged,
            file: sheet.file, line: sheet.line(node.pos), conds: ctx.conds, layer: ctx.layer, order: flat.length });
        }
        walk(sheet, node.rules, { ...ctx, parents: parsed.selectors, parentText: selectorText });
        continue;
      }
      const at = [...ctx.at, node.name];
      if (DESCRIPTOR.has(node.name)) {
        record(sheet,node.decls, `@${node.name}`, { ...ctx, at });
        walk(sheet, node.rules, { ...ctx, at, descriptor: true });
        continue;
      }
      if (!GROUPING.has(node.name)) {
        // Includes @apply, @tailwind and @theme: source for a build step, not the CSS a browser gets.
        issues.push({ file: sheet.file, line: sheet.line(node.pos), message: `@${node.name} is not an at-rule this gate reads; if it is build input, gate the built stylesheet` });
        continue;
      }
      let next = { ...ctx, at };
      if (node.name === 'media') next.conds = [...ctx.conds, { kind: 'media', tokens: node.prelude }];
      else if (node.name === 'supports') next.conds = [...ctx.conds, { kind: 'supports', tokens: node.prelude }];
      else if (node.name === 'container' || node.name === 'scope' || node.name.endsWith('document')) {
        next.conds = [...ctx.conds, { kind: 'unreadable', name: node.name }];
      } else if (node.name === 'starting-style') next.conds = [...ctx.conds, { kind: 'never' }];
      else if (node.name === 'layer') {
        const names = stringify(node.prelude).split(',').map(layerName).filter((name) => name.length);
        if (!node.block) { for (const name of names) layerPath(ctx.layer, name); continue; }
        next.layer = layerPath(ctx.layer, names[0] ?? [node]);
      }
      // Declarations written straight inside a grouping rule belong to the enclosing style rule.
      const judged = record(sheet,node.decls, ctx.parentText ?? `@${node.name}`, next);
      if (judged.length && ctx.parents) {
        flat.push({ selectors: ctx.parents, unsupported: [], selectorText: ctx.parentText, decls: judged,
          file: sheet.file, line: sheet.line(node.pos), conds: next.conds, layer: next.layer, order: flat.length });
      }
      walk(sheet, node.rules, next);
    }
  }

  for (const sheet of sheets) {
    const context = sheet.context ?? [];
    const conds = context.filter((item) => item.kind !== 'layer');
    let layer = UNLAYERED;
    // An unnamed layer is its own layer each time it is written, so the item itself is its name.
    for (const item of context) if (item.kind === 'layer') layer = layerPath(layer, item.name.length ? item.name : [item]);
    walk(sheet, sheet.rules, { conds, at: [], layer, parents: null, parentText: null, descriptor: false });
  }
  return { flat, declarations, issues };
}

export const layerName = (text) => text.trim().split('.').map((part) => part.trim()).filter(Boolean);

// true, false, or a string naming why the rule's condition cannot be decided.
export function applies(rule, vp) {
  let unknown = null;
  for (const cond of rule.conds) {
    if (cond.kind === 'never') return false;
    if (cond.kind === 'unreadable') { unknown ??= `@${cond.name}`; continue; }
    if (cond.kind === 'supports') {
      const first = trim(cond.tokens)[0];
      if (first?.type === 'ident' && first.value.toLowerCase() === 'not') return false;
      continue;
    }
    const verdict = evalMedia(cond.tokens, vp);
    if (verdict === false) return false;
    if (verdict === null) unknown ??= `@media ${stringify(cond.tokens)}`;
  }
  return unknown ?? true;
}

const SIZE_KEYWORDS = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32, 'xxx-large': 48 };
const SMALLER = 5 / 6;
const LARGER = 1.2;
const UA_FONT_SCALE = { h1: 2, h2: 1.5, h3: 1.17, h4: 1, h5: 0.83, h6: 0.67, small: SMALLER, sub: SMALLER, sup: SMALLER, big: LARGER };
const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar']);
const UA_HIDDEN = new Set(['head', 'script', 'style', 'template', 'title', 'meta', 'link', 'base', 'noscript', 'datalist', 'param', 'source', 'track']);
const INHERITING = new Set(['inherit', 'unset']);

const solid = (tokens) => tokens.filter((t) => t.type !== 'ws');
const keywordOf = (tokens) => {
  const items = solid(tokens);
  return items.length === 1 && items[0].type === 'ident' ? items[0].value.toLowerCase() : null;
};

// The size part of a `font` shorthand: the first length, percentage, size keyword or math function.
function fontShorthandSize(tokens) {
  const word = keywordOf(tokens);
  if (word && (INHERITING.has(word) || word === 'initial')) return tokens;
  if (word && SYSTEM_FONTS.has(word)) return null;
  const nodes = solid(nest(tokens));
  const k = nodes.findIndex((t) => (t.type === 'num' && t.unit) || t.type === 'fn'
    || (t.type === 'ident' && (t.value.toLowerCase() in SIZE_KEYWORDS || ['smaller', 'larger'].includes(t.value.toLowerCase()))));
  if (k < 0) return null;
  const node = nodes[k];
  if (node.type !== 'fn') return [node];
  // Re-read the function from the flat tokens so its arguments stay intact.
  const start = tokens.findIndex((t) => t.pos === node.pos && (t.type === 'function' || t.type === '('));
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    if (tokens[i].type === 'function' || tokens[i].type === '(') depth += 1;
    else if (tokens[i].type === ')') depth -= 1;
    if (!depth) return tokens.slice(start, i + 1);
  }
  return null;
}

function fontSize(el, win, parent, env, lookup) {
  const inherited = { px: parent.fontSize, known: parent.fontSizeKnown, source: parent.fontSizeSource };
  if (!win) {
    const scale = UA_FONT_SCALE[el.tag];
    return scale ? { ...inherited, px: parent.fontSize * scale, source: { browserDefault: el.tag } } : inherited;
  }
  const source = win.source;
  const read = readFontSize(win.decl, lookup, { em: parent.fontSize, pct: parent.fontSize, rem: env.rem, vw: env.vp.w, vh: env.vp.h });
  if (read === 'inherit') return inherited;
  if (!read) return { px: parent.fontSize, known: false, source };
  const known = (!read.relative || parent.fontSizeKnown) && (!read.rem || env.remKnown);
  return { px: read.px, known, source };
}

// Reads a `font-size` or `font` declaration against ctx { em, pct, rem, vw, vh }.
// Returns { px, relative, rem }, 'inherit', or null when the value cannot be resolved.
export function readFontSize(decl, lookup, ctx) {
  const substituted = substituteVars(decl.value, lookup);
  const tokens = substituted && (decl.prop === 'font' ? fontShorthandSize(substituted) : substituted);
  if (!tokens) return null;
  const word = keywordOf(tokens);
  if (word && INHERITING.has(word)) return 'inherit';
  if (word === 'initial') return { px: ROOT_FONT_PX, relative: false, rem: false };
  if (word && word in SIZE_KEYWORDS) return { px: SIZE_KEYWORDS[word], relative: false, rem: false };
  if (word === 'smaller' || word === 'larger') return { px: ctx.em * (word === 'smaller' ? SMALLER : LARGER), relative: true, rem: false };
  return evalLength(tokens, ctx);
}

function letterSpacing(win, parent, own, env, lookup) {
  if (!win) return { px: parent.letterSpacing, known: parent.letterSpacingKnown, source: parent.letterSpacingSource };
  const source = win.source;
  const tokens = substituteVars(win.decl.value, lookup);
  if (!tokens) return { px: 0, known: false, source };
  const word = keywordOf(tokens);
  if (word && (INHERITING.has(word) || word === 'revert')) return { px: parent.letterSpacing, known: parent.letterSpacingKnown, source: parent.letterSpacingSource };
  if (word === 'normal' || word === 'initial') return { px: 0, known: true, source };
  // Only the sign is judged, so an unknown font size still gives a usable answer for em values.
  const em = Math.max(own.px, 1);
  const length = evalLength(tokens, { em, pct: em, rem: env.rem, vw: env.vp.w, vh: env.vp.h });
  return length ? { px: length.px, known: true, source } : { px: 0, known: false, source };
}

function backdrop(win, lookup) {
  if (!win) return { state: 'none' };
  const tokens = substituteVars(win.decl.value, lookup);
  if (!tokens) return { state: 'unknown', source: win.source };
  const text = stringify(tokens).toLowerCase();
  const off = !text || ['none', 'initial', 'unset', 'inherit', 'revert', 'revert-layer'].includes(text);
  return { state: off ? 'none' : 'on', source: win.source, value: text };
}

// { image: true|false|null, alpha: number|null }; null means declared but unreadable.
function background(winImage, winColour, lookup) {
  let image = false;
  let alpha = 0;
  if (winImage) {
    const tokens = substituteVars(winImage.decl.value, lookup);
    image = tokens ? readBackground(tokens, false).image : null;
  }
  if (winColour) {
    const tokens = substituteVars(winColour.decl.value, lookup);
    if (!tokens) alpha = null;
    else if (winColour.decl.prop === 'background') alpha = readBackground(tokens, true).alpha;
    else alpha = ['initial', 'unset', 'revert'].includes(keywordOf(tokens)) ? 0 : alphaOf(tokens);
  }
  return { image, alpha };
}

// `all` resets every property but the custom ones.
const SHORTHANDS = { font: ['font-size'], background: ['background-image', 'background-color'],
  all: [...JUDGED].filter((prop) => !['font', 'background', 'all'].includes(prop)) };

function outranks(a, b) {
  if (a.important !== b.important) return a.important;
  if (a.inline !== b.inline) return a.inline;
  const layer = compareLayers(a.layer, b.layer);
  // For important declarations the layer order runs backwards.
  if (layer) return a.important ? layer < 0 : layer > 0;
  const spec = compareSpecificity(a.specificity, b.specificity);
  // Candidates are offered in source order, so on a full tie the later declaration wins.
  return spec !== 0 ? spec > 0 : a.order >= b.order;
}

// Custom properties as their element computes them: var() is replaced where the property is set, so
// a child that redefines an inner property does not change what it inherits. Properties that refer
// to each other in a loop are all invalid, which reads as null; a reference inside a fallback counts
// even when the fallback is not used.
function computeVars(inherited, declared) {
  const vars = Object.create(inherited);
  const loops = (name) => {
    const seen = new Set();
    const next = [name];
    while (next.length) {
      for (const ref of varNames(declared[next.pop()])) {
        if (ref === name) return true;
        if (ref in declared && !seen.has(ref)) { seen.add(ref); next.push(ref); }
      }
    }
    return false;
  };
  const read = (name) => {
    if (!(name in declared) || Object.hasOwn(vars, name)) return vars[name] ?? null;
    const word = keywordOf(declared[name]);
    vars[name] = word && INHERITING.has(word) ? inherited[name] ?? null
      : word === 'initial' || loops(name) ? null : substituteVars(declared[name], read);
    return vars[name];
  };
  for (const name of Object.keys(declared)) read(name);
  return vars;
}

const declaredVars = (winners) => {
  const declared = Object.create(null);
  for (const prop of Object.keys(winners)) if (prop.startsWith('--')) declared[prop] = winners[prop].decl.value;
  return declared;
};

// The winning declaration of each judged property on an element, or on one of its pseudo-elements.
function cascade(el, active, inline, pseudoElement = null) {
  const winners = Object.create(null);
  const consider = (decl, meta) => {
    const candidate = { decl, ...meta, important: decl.important };
    for (const prop of SHORTHANDS[decl.prop] ?? [decl.prop]) {
      if (!winners[prop] || outranks(candidate, winners[prop])) winners[prop] = candidate;
    }
  };
  for (const rule of active) {
    let best = null;
    for (const selector of rule.selectors) {
      if (selector.pseudoElement !== pseudoElement || !matches(el, selector)) continue;
      if (!best || compareSpecificity(selector.specificity, best) > 0) best = selector.specificity;
    }
    if (!best) continue;
    const source = { file: rule.file, line: rule.line, selector: rule.selectorText };
    for (const decl of rule.decls) consider(decl, { inline: false, layer: rule.layer, specificity: best, order: rule.order, source });
  }
  for (const { decl, source } of inline) {
    consider(decl, { inline: true, layer: UNLAYERED, specificity: [0, 0, 0], order: 0, source });
  }
  return winners;
}

// What a pseudo-element writes: { tokens, source }, or null when it is not there.
export function generatedContent(el, active, style, pseudoElement) {
  const winners = cascade(el, active, [], pseudoElement);
  if (!winners.content) return null;
  const vars = computeVars(style.vars, declaredVars(winners));
  const read = (prop) => winners[prop] && substituteVars(winners[prop].decl.value, (name) => vars[name] ?? null);
  if (read('display') && keywordOf(read('display')) === 'none') return null;
  const tokens = read('content');
  return tokens ? { tokens, source: winners.content.source } : null;
}

// Computes the judged properties for every element at one viewport.
// `inlineDecls(el)` returns the parsed style attribute with a source for each declaration.
export function computeStyles(elements, flat, vp, inlineDecls) {
  const unknownConditions = [];
  const active = [];
  for (const rule of flat) {
    const verdict = applies(rule, vp);
    if (verdict === true) active.push(rule);
    else if (verdict !== false) unknownConditions.push({ rule, reason: verdict });
  }
  const styles = new Map();
  const env = { vp, rem: ROOT_FONT_PX, remKnown: true };
  const rootDefaults = { fontSize: ROOT_FONT_PX, fontSizeKnown: true, fontSizeSource: null, letterSpacing: 0,
    letterSpacingKnown: true, letterSpacingSource: null, hidden: false, vars: Object.create(null) };

  for (const el of elements) {
    const parentEl = parentElement(el);
    const parent = parentEl ? styles.get(parentEl) : rootDefaults;
    const winners = cascade(el, active, inlineDecls(el));
    const vars = computeVars(parent.vars, declaredVars(winners));
    const lookup = (name) => vars[name] ?? null;
    const size = fontSize(el, winners['font-size'], parent, env, lookup);
    if (!parentEl) { env.rem = size.px; env.remKnown = size.known; }
    const spacing = letterSpacing(winners['letter-spacing'], parent, size, env, lookup);
    const keyword = (prop) => {
      const tokens = winners[prop] && substituteVars(winners[prop].decl.value, lookup);
      return tokens ? stringify(tokens).toLowerCase() : null;
    };
    const visibility = keyword('visibility');
    styles.set(el, {
      fontSize: size.px, fontSizeKnown: size.known, fontSizeSource: size.source,
      letterSpacing: spacing.px, letterSpacingKnown: spacing.known, letterSpacingSource: spacing.source,
      backdrop: backdrop(winners['backdrop-filter'] ?? winners['-webkit-backdrop-filter'], lookup),
      background: background(winners['background-image'], winners['background-color'], lookup),
      backgroundSource: (winners['background-color'] ?? winners['background-image'])?.source ?? null,
      position: keyword('position') ?? 'static',
      display: keyword('display'),
      gridArea: keyword('grid-area'),
      hidden: parent.hidden || el.inert || UA_HIDDEN.has(el.tag) || keyword('display') === 'none'
        || visibility === 'hidden' || visibility === 'collapse'
        || (el.attrs.hidden !== undefined && el.attrs.hidden !== 'until-found'),
      vars,
    });
  }
  return { styles, active, unknownConditions };
}
