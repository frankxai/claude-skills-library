// CSS value readers for the page gate: var() substitution, length arithmetic (calc, min, max,
// clamp), colour alpha and media queries. Every reader returns null when it cannot decide, and
// the gate turns a null it needed into a coverage error.

import { splitTop, trim } from './page-css.mjs';

const ABSOLUTE_PX = { px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };
const WIDTH_UNITS = new Set(['vw', 'svw', 'lvw', 'dvw', 'vi', 'svi', 'lvi', 'dvi']);
const HEIGHT_UNITS = new Set(['vh', 'svh', 'lvh', 'dvh', 'vb', 'svb', 'lvb', 'dvb']);
// ex and ch depend on the font; half an em is the usual approximation.
const HALF_EM_UNITS = new Set(['ex', 'ch', 'rex', 'rch']);
const VAR_DEPTH = 16;

// Groups function and parenthesis contents: { type: 'fn', name, args }. A bare `(` has name ''.
export function nest(tokens) {
  let i = 0;
  function read() {
    const out = [];
    while (i < tokens.length) {
      const t = tokens[i];
      i += 1;
      if (t.type === ')') return out;
      if (t.type === 'function' || t.type === '(') out.push({ type: 'fn', name: t.value ?? '', args: read(), pos: t.pos });
      else out.push(t);
    }
    return out;
  }
  return read();
}

const solid = (nodes) => nodes.filter((t) => t.type !== 'ws');
const isDelim = (t, ...values) => t?.type === 'delim' && values.includes(t.value);

// Replaces every var() with the custom property's value. Returns null when a var() has neither
// a value nor a fallback, or when properties refer to each other in a loop.
export function substituteVars(tokens, lookup, depth = 0) {
  if (depth > VAR_DEPTH) return null;
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.type !== 'function' || t.value !== 'var') { out.push(t); continue; }
    const inner = [];
    let open = 1;
    for (i += 1; i < tokens.length; i += 1) {
      const u = tokens[i];
      if (u.type === 'function' || u.type === '(') open += 1;
      else if (u.type === ')') open -= 1;
      if (!open) break;
      inner.push(u);
    }
    const [head, ...rest] = splitTop(inner, 'comma');
    const name = solid(head)[0];
    const fallback = rest.length ? rest.flatMap((part, k) => (k ? [{ type: 'comma' }, ...part] : part)) : null;
    const found = name?.type === 'ident' ? lookup(name.value) : null;
    const value = (found && substituteVars(found, lookup, depth + 1))
      ?? (fallback && substituteVars(fallback, lookup, depth + 1));
    if (!value) return null;
    out.push(...value);
  }
  return out;
}

// Every custom property a value refers to, fallbacks included.
export const varNames = (tokens) => tokens.flatMap((t, i) => {
  if (t.type !== 'function' || t.value !== 'var') return [];
  const name = tokens.slice(i + 1).find((u) => u.type !== 'ws');
  return name?.type === 'ident' ? [name.value] : [];
});

export const hasVar = (tokens) => tokens.some((t) => t.type === 'function' && t.value === 'var');

// ctx: { em, rem, vw, vh, pct } in px. `pct` is left undefined where a percentage is not a length.
// Returns { px, relative, rem }: `relative` says the result depends on em or a percentage,
// `rem` that it depends on the root font size.
export function evalLength(tokens, ctx) {
  const state = { relative: false, rem: false };
  const value = evalExpr(nest(trim(tokens)), ctx, state);
  if (!value) return null;
  if (value.len !== undefined) return { px: value.len, relative: state.relative, rem: state.rem };
  return value.num === 0 ? { px: 0, relative: false, rem: false } : null;
}

function dimension(t, ctx, state) {
  const { value, unit } = t;
  if (!unit) return { num: value };
  if (unit === '%') {
    if (ctx.pct === undefined) return null;
    state.relative = true;
    return { len: (value / 100) * ctx.pct };
  }
  if (unit === 'em') { state.relative = true; return { len: value * ctx.em }; }
  if (unit === 'rem') { state.rem = true; return { len: value * ctx.rem }; }
  if (HALF_EM_UNITS.has(unit)) { state.relative = true; return { len: value * ctx.em * 0.5 }; }
  if (WIDTH_UNITS.has(unit)) return { len: (value * ctx.vw) / 100 };
  if (HEIGHT_UNITS.has(unit)) return { len: (value * ctx.vh) / 100 };
  if (unit === 'vmin') return { len: (value * Math.min(ctx.vw, ctx.vh)) / 100 };
  if (unit === 'vmax') return { len: (value * Math.max(ctx.vw, ctx.vh)) / 100 };
  return unit in ABSOLUTE_PX ? { len: value * ABSOLUTE_PX[unit] } : null;
}

function evalFn(node, ctx, state) {
  if (node.name === '' || node.name === 'calc') return evalExpr(node.args, ctx, state);
  if (!['min', 'max', 'clamp'].includes(node.name)) return null;
  const args = splitTop(node.args, 'comma').map((part) => {
    const only = solid(part);
    if (only.length === 1 && only[0].type === 'ident' && only[0].value.toLowerCase() === 'none') return 'none';
    return evalExpr(part, ctx, state);
  });
  const values = args.filter((a) => a !== 'none');
  if (!values.length || values.some((v) => !v)) return null;
  const key = values[0].len !== undefined ? 'len' : 'num';
  if (values.some((v) => v[key] === undefined)) return null;
  const pick = (fn, list) => ({ [key]: fn(...list.map((v) => v[key])) });
  if (node.name === 'min') return pick(Math.min, values);
  if (node.name === 'max') return pick(Math.max, values);
  if (args.length !== 3 || args[1] === 'none') return null;
  let out = args[1];
  if (args[2] !== 'none') out = pick(Math.min, [out, args[2]]);
  if (args[0] !== 'none') out = pick(Math.max, [out, args[0]]);
  return out;
}

function evalExpr(nodes, ctx, state) {
  const items = solid(nodes);
  let p = 0;
  const unit = () => {
    const t = items[p];
    p += 1;
    if (t?.type === 'num') return dimension(t, ctx, state);
    if (t?.type === 'fn') return evalFn(t, ctx, state);
    return null;
  };
  const product = () => {
    let a = unit();
    while (a && isDelim(items[p], '*', '/')) {
      const op = items[p].value;
      p += 1;
      const b = unit();
      if (!b) return null;
      const aLen = a.len !== undefined;
      const bLen = b.len !== undefined;
      if (op === '*') {
        if (aLen && bLen) return null;
        a = aLen ? { len: a.len * b.num } : bLen ? { len: a.num * b.len } : { num: a.num * b.num };
      } else {
        if (bLen || b.num === 0) return null;
        a = aLen ? { len: a.len / b.num } : { num: a.num / b.num };
      }
    }
    return a;
  };
  let a = product();
  while (a && p < items.length) {
    if (!isDelim(items[p], '+', '-')) return null;
    const sign = items[p].value === '+' ? 1 : -1;
    p += 1;
    const b = product();
    if (!b || (a.len !== undefined) !== (b.len !== undefined)) return null;
    a = a.len !== undefined ? { len: a.len + sign * b.len } : { num: a.num + sign * b.num };
  }
  return a;
}

const COLOUR_FNS = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color']);
// `url` is here because a quoted url("...") lexes as a function, an unquoted one as a url token.
const IMAGE_FNS = /gradient$|^(url|image|image-set|-webkit-image-set|cross-fade|element|paint)$/;
const NOT_A_COLOUR = new Set(['none', 'repeat', 'no-repeat', 'repeat-x', 'repeat-y', 'space', 'round', 'scroll',
  'fixed', 'local', 'center', 'top', 'left', 'right', 'bottom', 'cover', 'contain', 'auto', 'border-box',
  'padding-box', 'content-box', 'text', 'inherit', 'initial', 'unset', 'revert', 'revert-layer']);

function alphaNumber(t) {
  if (t?.type === 'num') return Math.max(0, Math.min(1, t.unit === '%' ? t.value / 100 : t.value));
  if (t?.type === 'ident' && t.value.toLowerCase() === 'none') return 0;
  return null;
}

// Alpha of one colour node in [0, 1]; null when it cannot be read.
function alphaOfNode(t) {
  if (!t) return null;
  if (t.type === 'ident') {
    const k = t.value.toLowerCase();
    if (k === 'transparent') return 0;
    return k === 'currentcolor' || NOT_A_COLOUR.has(k) ? null : 1;
  }
  if (t.type === 'hash') {
    const h = t.value;
    if (h.length === 4) return parseInt(h[3] + h[3], 16) / 255;
    if (h.length === 8) return parseInt(h.slice(6), 16) / 255;
    return h.length === 3 || h.length === 6 ? 1 : null;
  }
  if (t.type !== 'fn') return null;
  if (COLOUR_FNS.has(t.name)) {
    const items = solid(t.args);
    const slash = items.findIndex((x) => isDelim(x, '/'));
    if (slash >= 0) return alphaNumber(items[slash + 1]);
    const parts = splitTop(t.args, 'comma');
    return parts.length === 4 ? alphaNumber(solid(parts[3])[0]) : 1;
  }
  if (t.name === 'color-mix' || t.name === 'light-dark') {
    const parts = splitTop(t.args, 'comma').slice(t.name === 'color-mix' ? 1 : 0);
    const alphas = parts.map((part) => alphaOfNode(solid(part).find((x) => x.type !== 'num')));
    return alphas.length && alphas.every((a) => a !== null) ? Math.min(...alphas) : null;
  }
  return null;
}

export function alphaOf(tokens) {
  const items = solid(nest(tokens));
  return items.length === 1 ? alphaOfNode(items[0]) : null;
}

const isImageNode = (t) => t.type === 'url' || (t.type === 'fn' && IMAGE_FNS.test(t.name));

// Reads a `background-image` value or a `background` shorthand: does it paint an image, and how
// opaque is its colour? `alpha` is null when a colour is present but cannot be read.
export function readBackground(tokens, shorthand) {
  const items = solid(nest(tokens));
  const image = items.some(isImageNode);
  if (!shorthand) return { image };
  const lastLayer = solid(nest(splitTop(tokens, 'comma').pop()));
  const colours = lastLayer.filter((t) => !isImageNode(t) && t.type !== 'num' && !isDelim(t, '/')
    && !(t.type === 'ident' && NOT_A_COLOUR.has(t.value.toLowerCase())) && !(t.type === 'fn' && !alphaFn(t)));
  return { image, alpha: colours.length ? alphaOfNode(colours[colours.length - 1]) : 0 };
}

const alphaFn = (t) => COLOUR_FNS.has(t.name) || t.name === 'color-mix' || t.name === 'light-dark';

// --- media queries ---------------------------------------------------------------------------
// Three-valued: true, false, or null for a feature this gate cannot evaluate.

const and3 = (a, b) => (a === false || b === false ? false : a === null || b === null ? null : true);
const or3 = (a, b) => (a === true || b === true ? true : a === null || b === null ? null : false);
const not3 = (a) => (a === null ? null : !a);
const MEDIA_TYPES = { all: true, screen: true, print: false, speech: false, tty: false, tv: false,
  projection: false, handheld: false, braille: false, embossed: false, aural: false };
const PREFERENCE_DEFAULTS = {
  'prefers-reduced-motion': 'no-preference', 'prefers-color-scheme': 'light', 'prefers-contrast': 'no-preference',
  'prefers-reduced-transparency': 'no-preference', 'prefers-reduced-data': 'no-preference',
  'forced-colors': 'none', 'inverted-colors': 'none', 'display-mode': 'browser', scripting: 'enabled', update: 'fast',
};
const MEDIA_CTX = { em: 16, rem: 16, vw: 0, vh: 0 };

function mediaLength(nodes) {
  const items = solid(nodes);
  if (items.length !== 1 || items[0].type !== 'num') return null;
  const d = dimension(items[0], MEDIA_CTX, {});
  return d?.len ?? (d?.num === 0 ? 0 : null);
}

function mediaFeature(node, vp) {
  const items = solid(node.args);
  if (items.some((t) => t.type === 'fn') || ['not', 'and', 'or'].includes(items[0]?.value?.toLowerCase?.())) {
    return mediaCondition(items, vp);
  }
  const size = { width: vp.w, height: vp.h };
  const colon = items.findIndex((t) => t.type === 'colon');
  if (colon < 0 && items.length === 1 && items[0].type === 'ident') {
    const name = items[0].value.toLowerCase();
    if (name === 'hover' || name === 'any-hover') return vp.hover;
    if (name === 'color' || name in size) return true;
    return name === 'monochrome' ? false : null;
  }
  if (colon === 1 && items[0].type === 'ident') {
    const name = items[0].value.toLowerCase();
    const value = items.slice(2);
    const word = value.length === 1 && value[0].type === 'ident' ? value[0].value.toLowerCase() : null;
    const range = /^(min|max)-(width|height)$/.exec(name);
    if (range || name in size) {
      const px = mediaLength(value);
      if (px === null) return null;
      const have = size[range ? range[2] : name];
      return range ? (range[1] === 'min' ? have >= px : have <= px) : have === px;
    }
    if (name === 'orientation') return word === (vp.w > vp.h ? 'landscape' : 'portrait');
    if (name === 'hover' || name === 'any-hover') return word === (vp.hover ? 'hover' : 'none');
    if (name === 'pointer' || name === 'any-pointer') return word === (vp.hover ? 'fine' : 'coarse');
    return name in PREFERENCE_DEFAULTS && word ? word === PREFERENCE_DEFAULTS[name] : null;
  }
  return mediaRange(items, size);
}

// Range syntax: `width >= 600px`, `400px <= width < 900px`.
function mediaRange(items, size) {
  const operands = [];
  const ops = [];
  for (let i = 0; i < items.length; i += 1) {
    const t = items[i];
    if (isDelim(t, '<', '>', '=')) {
      const eq = isDelim(items[i + 1], '=') && t.value !== '=';
      ops.push(t.value + (eq ? '=' : ''));
      if (eq) i += 1;
    } else if (t.type === 'ident' && t.value.toLowerCase() in size) operands.push(size[t.value.toLowerCase()]);
    else if (t.type === 'num') operands.push(mediaLength([t]));
    else return null;
  }
  if (!ops.length || operands.length !== ops.length + 1 || operands.some((v) => v === null)) return null;
  const test = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b };
  return ops.every((op, k) => test[op](operands[k], operands[k + 1]));
}

function mediaCondition(items, vp) {
  let p = 0;
  let negate = false;
  let result = true;
  const word = () => (items[p]?.type === 'ident' ? items[p].value.toLowerCase() : null);
  if (word() === 'not') { negate = true; p += 1; } else if (word() === 'only') p += 1;
  if (word() && items[p].type === 'ident') {
    result = word() in MEDIA_TYPES ? MEDIA_TYPES[word()] : null;
    p += 1;
    if (word() === 'and') p += 1; else if (p < items.length) return null;
  }
  let joiner = 'and';
  while (p < items.length) {
    const inner = word() === 'not';
    if (inner) p += 1;
    const t = items[p];
    if (t?.type !== 'fn' || t.name !== '') return null;
    const value = inner ? not3(mediaFeature(t, vp)) : mediaFeature(t, vp);
    result = joiner === 'and' ? and3(result, value) : or3(result, value);
    p += 1;
    if (p >= items.length) break;
    joiner = word();
    if (joiner !== 'and' && joiner !== 'or') return null;
    p += 1;
  }
  return negate ? not3(result) : result;
}

export function evalMedia(tokens, vp) {
  const queries = splitTop(trim(tokens), 'comma').map((q) => solid(nest(q)));
  if (queries.length === 1 && !queries[0].length) return true;
  return queries.map((q) => (q.length ? mediaCondition(q, vp) : null)).reduce(or3, false);
}
