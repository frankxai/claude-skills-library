// Selector parser and matcher for the page gate. Dependency-free.
//
// Reads Selectors Level 4 as far as static pages need: type, universal, class, id, attribute,
// the four combinators, structural pseudo-classes, :is / :where / :not, and CSS nesting (`&`).
// State pseudo-classes such as :hover depend on what the reader does, so the page is judged twice:
// at rest, and with every state taken as true (see withStates). Anything else is listed in `unsupported`, and the gate reports a
// coverage error when such a selector guards a property it checks.

import { splitTop, stringify, trim } from './page-css.mjs';
import { elementChildren, parentElement } from './page-html.mjs';

const STATE = new Set(['hover', 'active', 'focus', 'focus-visible', 'focus-within', 'visited', 'target', 'target-within',
  'checked', 'indeterminate', 'default', 'valid', 'invalid', 'required', 'optional', 'read-only', 'read-write',
  'placeholder-shown', 'disabled', 'enabled', 'open', 'popover-open', 'modal', 'fullscreen', 'autofill', 'user-valid',
  'user-invalid', 'playing', 'paused', 'current', 'in-range', 'out-of-range', 'defined']);
const CONTROLS = new Set(['input', 'select', 'textarea', 'button']);
const has = (el, name) => el.attrs[name] !== undefined;
const isControl = (el) => CONTROLS.has(el.tag);
const isBlank = (el) => !el.attrs.value && !el.children.some((c) => c.tag || c.text.trim());
const isInvalid = (el) => isControl(el) && el.tag !== 'button' && has(el, 'required') && !has(el, 'checked') && isBlank(el);
const isEditable = (el) => (['input', 'textarea'].includes(el.tag) && !has(el, 'readonly') && !has(el, 'disabled'))
  || (has(el, 'contenteditable') && el.attrs.contenteditable !== 'false');
// What each state is on a page nobody has touched yet. A state that is not listed is off.
const AT_REST = {
  checked: (el) => has(el, 'checked') || has(el, 'selected'),
  default: (el) => has(el, 'checked') || has(el, 'selected'),
  disabled: (el) => has(el, 'disabled'),
  enabled: (el) => isControl(el) && !has(el, 'disabled'),
  required: (el) => isControl(el) && has(el, 'required'),
  optional: (el) => isControl(el) && el.tag !== 'button' && !has(el, 'required'),
  'read-write': isEditable,
  'read-only': (el) => !isEditable(el),
  'placeholder-shown': (el) => has(el, 'placeholder') && isBlank(el),
  open: (el) => has(el, 'open'),
  invalid: isInvalid,
  valid: (el) => isControl(el) && !isInvalid(el),
  'in-range': (el) => el.tag === 'input' && (has(el, 'min') || has(el, 'max')),
  paused: (el) => el.tag === 'video' || el.tag === 'audio',
  defined: () => true,
};
let engaged = false;

// Runs `work` with the state pseudo-classes read at rest, or all taken as true.
export function withStates(allOn, work) {
  engaged = allOn;
  try { return work(); } finally { engaged = false; }
}
const LEGACY_PSEUDO_ELEMENTS = new Set(['before', 'after', 'first-line', 'first-letter']);
const LOGICAL = new Set(['is', 'where', 'not', 'matches', '-webkit-any', '-moz-any']);
const NTH = new Set(['nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type']);
const STRUCTURAL = new Set(['root', 'scope', 'first-child', 'last-child', 'only-child', 'first-of-type', 'last-of-type',
  'only-of-type', 'empty', 'link', 'any-link']);

const emptyCompound = () => ({ tag: null, id: null, classes: [], attrs: [], pseudos: [], nest: false });

// Stands for the element :has() is written on; each argument is matched relative to it.
const ANCHOR = { parts: [{ comb: null, compound: { ...emptyCompound(), pseudos: [{ name: 'anchor' }] } }], specificity: [0, 0, 0] };
let anchor = null;

// Collects the tokens of a function or bracket body, leaving the cursor after its closer.
function body(tokens, start, closer) {
  const out = [];
  let depth = 1;
  let i = start;
  for (; i < tokens.length; i += 1) {
    const type = tokens[i].type;
    if (type === 'function' || type === '(' || type === '[') depth += 1;
    else if (type === ')' || type === ']') depth -= 1;
    if (!depth && type === closer) break;
    out.push(tokens[i]);
  }
  return [out, i + 1];
}

function parseNth(tokens) {
  const text = stringify(tokens).replace(/\s+/g, '').toLowerCase();
  if (text === 'odd') return { a: 2, b: 1 };
  if (text === 'even') return { a: 2, b: 0 };
  const m = /^(?:([+-]?\d*)n)?([+-]?\d+)?$/.exec(text);
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const a = m[1] === undefined ? 0 : m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
  return { a, b: Number(m[2] ?? 0) };
}

function parseAttribute(tokens) {
  const items = tokens.filter((t) => t.type !== 'ws');
  if (items[0]?.type !== 'ident') return null;
  const attr = { name: items[0].value.toLowerCase(), op: null, value: null, insensitive: false };
  let i = 1;
  let op = '';
  while (items[i]?.type === 'delim') { op += items[i].value; i += 1; }
  if (!op) return items.length === 1 ? attr : null;
  if (!['=', '~=', '|=', '^=', '$=', '*='].includes(op)) return null;
  const value = items[i];
  if (value?.type !== 'ident' && value?.type !== 'string' && value?.type !== 'num') return null;
  attr.op = op;
  attr.value = value.type === 'num' ? `${value.value}${value.unit}` : value.value;
  attr.insensitive = items[i + 1]?.type === 'ident' && items[i + 1].value.toLowerCase() === 'i';
  return attr;
}

function parseComplex(tokens, parents, unsupported, insideHas) {
  const parts = [];
  let cur = null;
  let curComb = null;
  let pending = null;
  let pseudoElement = null;
  const begin = () => {
    if (!cur) { cur = emptyCompound(); curComb = pending; pending = null; }
    return cur;
  };
  const flush = () => { if (cur) { parts.push({ comb: curComb, compound: cur }); cur = null; } };

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const next = tokens[i + 1];
    if (t.type === 'ws') {
      flush();
      if (parts.length && !pending) pending = ' ';
    } else if (t.type === 'delim' && '>+~'.includes(t.value)) {
      flush();
      pending = t.value;
    } else if (t.type === 'delim' && t.value === '*') {
      begin();
    } else if (t.type === 'delim' && t.value === '&') {
      begin().nest = true;
    } else if (t.type === 'delim' && t.value === '.' && next?.type === 'ident') {
      begin().classes.push(next.value);
      i += 1;
    } else if (t.type === 'ident') {
      begin().tag = t.value.toLowerCase();
    } else if (t.type === 'hash') {
      begin().id = t.value;
    } else if (t.type === '[') {
      const [inner, end] = body(tokens, i + 1, ']');
      const attr = parseAttribute(inner);
      if (attr) begin().attrs.push(attr); else unsupported.push(`[${stringify(inner)}]`);
      i = end - 1;
    } else if (t.type === 'colon') {
      const double = next?.type === 'colon';
      const name = tokens[i + (double ? 2 : 1)];
      i += double ? 2 : 1;
      if (name?.type !== 'ident' && name?.type !== 'function') { unsupported.push(':'); continue; }
      const key = name.value.toLowerCase();
      let args = null;
      if (name.type === 'function') { [args, i] = body(tokens, i + 1, ')'); i -= 1; }
      if (double || (!args && LEGACY_PSEUDO_ELEMENTS.has(key))) {
        begin();
        pseudoElement = key;
      } else if (!args && (key === 'host' || STATE.has(key) || STRUCTURAL.has(key))) {
        begin().pseudos.push({ name: key });
      } else if (args && (key === 'host' || key === 'host-context')) {
        // Matches only from inside a shadow root, which the gate reports on its own.
        begin().pseudos.push({ name: 'host' });
      } else if (args && key === 'has' && !args.some((t) => t.type === 'delim' && t.value === '&')) {
        if (insideHas) unsupported.push(':has() inside :has()');
        const list = parseSelectorList(args, [ANCHOR], true);
        unsupported.push(...list.unsupported);
        begin().pseudos.push({ name: 'has', list: list.selectors, seen: { rest: new WeakMap(), engaged: new WeakMap() } });
      } else if (args && LOGICAL.has(key)) {
        const list = parseSelectorList(args, null, insideHas);
        unsupported.push(...list.unsupported);
        begin().pseudos.push({ name: key === 'not' ? 'not' : key === 'where' ? 'where' : 'is', list: list.selectors });
      } else if (args && NTH.has(key) && parseNth(args)) {
        begin().pseudos.push({ name: key, nth: parseNth(args) });
      } else {
        unsupported.push(`:${key}${args ? '()' : ''}`);
      }
    } else {
      unsupported.push(stringify([t]));
    }
  }
  flush();
  if (!parts.length) return null;

  if (parents) {
    const scope = { name: 'is', list: parents };
    let placed = false;
    for (const part of parts) {
      if (part.compound.nest) { part.compound.pseudos.push(scope); placed = true; }
    }
    if (!placed) {
      parts[0].comb ??= ' ';
      parts.unshift({ comb: null, compound: { ...emptyCompound(), pseudos: [scope] } });
    }
  } else if (parts[0].comb || parts.some((p) => p.compound.nest)) {
    unsupported.push('a relative selector outside a nested rule');
  }
  return { parts, pseudoElement, specificity: specificityOf(parts, pseudoElement) };
}

// `parents` is the selector list of the enclosing rule when the selector is nested.
export function parseSelectorList(tokens, parents = null, insideHas = false) {
  const unsupported = [];
  const selectors = splitTop(tokens, 'comma')
    .map((part) => parseComplex(trim(part), parents, unsupported, insideHas))
    .filter(Boolean);
  return { selectors, unsupported };
}

function specificityOf(parts, pseudoElement) {
  const total = [0, 0, pseudoElement ? 1 : 0];
  for (const { compound } of parts) {
    if (compound.id) total[0] += 1;
    total[1] += compound.classes.length + compound.attrs.length;
    if (compound.tag) total[2] += 1;
    for (const pseudo of compound.pseudos) {
      if (pseudo.name === 'where') continue;
      if (!pseudo.list) { total[1] += 1; continue; }
      const best = pseudo.list.map((s) => s.specificity).sort(compareSpecificity).pop() ?? [0, 0, 0];
      for (let k = 0; k < 3; k += 1) total[k] += best[k];
    }
  }
  return total;
}

export const compareSpecificity = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const classesOf = (el) => (el.classSet ??= new Set((el.attrs.class ?? '').split(/\s+/).filter(Boolean)));

function matchAttribute(el, attr) {
  let have = el.attrs[attr.name];
  if (have === undefined) return false;
  if (!attr.op) return true;
  let want = attr.value;
  if (attr.insensitive) { have = have.toLowerCase(); want = want.toLowerCase(); }
  switch (attr.op) {
    case '=': return have === want;
    case '~=': return have.split(/\s+/).includes(want);
    case '|=': return have === want || have.startsWith(`${want}-`);
    case '^=': return want !== '' && have.startsWith(want);
    case '$=': return want !== '' && have.endsWith(want);
    default: return want !== '' && have.includes(want);
  }
}

function siblingsOf(el, sameType) {
  const parent = parentElement(el);
  const all = parent ? elementChildren(parent) : [el];
  return sameType ? all.filter((s) => s.tag === el.tag) : all;
}

function matchNth({ a, b }, position) {
  if (a === 0) return position === b;
  const steps = (position - b) / a;
  return Number.isInteger(steps) && steps >= 0;
}

const descendants = (el) => elementChildren(el).flatMap((child) => [child, ...descendants(child)]);

// The markup never changes while it is judged, so each element's answer is kept.
function matchHas(el, pseudo) {
  const seen = engaged ? pseudo.seen.engaged : pseudo.seen.rest;
  if (seen.has(el)) return seen.get(el);
  const outer = anchor;
  anchor = el;
  const found = pseudo.list.some((selector) => {
    const inside = [' ', '>'].includes(selector.parts[1].comb);
    const from = inside ? el : parentElement(el);
    return Boolean(from) && descendants(from).some((candidate) => matches(candidate, selector));
  });
  anchor = outer;
  seen.set(el, found);
  return found;
}

function matchPseudo(el, pseudo) {
  const { name } = pseudo;
  if (name === 'has') return matchHas(el, pseudo);
  if (name === 'anchor') return el === anchor;
  if (name === 'host') return false; // only matches from inside a shadow root
  if (STATE.has(name)) return engaged || Boolean(AT_REST[name]?.(el));
  if (name === 'is' || name === 'where') return pseudo.list.some((s) => matches(el, s));
  if (name === 'not') return !pseudo.list.some((s) => matches(el, s));
  if (name === 'root' || name === 'scope') return el.tag === 'html' && !parentElement(el);
  if (name === 'link' || name === 'any-link') return (el.tag === 'a' || el.tag === 'area') && el.attrs.href !== undefined;
  if (name === 'empty') return !el.children.some((c) => c.tag || c.text);
  const ofType = name.includes('of-type');
  const list = siblingsOf(el, ofType);
  const fromStart = list.indexOf(el) + 1;
  const fromEnd = list.length - fromStart + 1;
  if (name.startsWith('nth-last')) return matchNth(pseudo.nth, fromEnd);
  if (name.startsWith('nth')) return matchNth(pseudo.nth, fromStart);
  if (name.startsWith('first')) return fromStart === 1;
  if (name.startsWith('last')) return fromEnd === 1;
  return list.length === 1;
}

function matchCompound(el, c) {
  if (c.tag && c.tag !== el.tag) return false;
  if (c.id && c.id !== el.attrs.id) return false;
  if (c.classes.length) {
    const have = classesOf(el);
    if (!c.classes.every((name) => have.has(name))) return false;
  }
  return c.attrs.every((attr) => matchAttribute(el, attr)) && c.pseudos.every((pseudo) => matchPseudo(el, pseudo));
}

function previousSibling(el) {
  const list = siblingsOf(el, false);
  return list[list.indexOf(el) - 1] ?? null;
}

function matchFrom(el, parts, k) {
  if (!matchCompound(el, parts[k].compound)) return false;
  if (k === 0) return true;
  const step = parts[k].comb === '>' || parts[k].comb === ' ' ? parentElement : previousSibling;
  const once = parts[k].comb === '>' || parts[k].comb === '+';
  for (let other = step(el); other; other = step(other)) {
    if (matchFrom(other, parts, k - 1)) return true;
    if (once) return false;
  }
  return false;
}

// Matches the element itself; a pseudo-element on the selector is ignored here.
export function matches(el, selector) {
  return matchFrom(el, selector.parts, selector.parts.length - 1);
}

export const subjectOf = (selector) => selector.parts[selector.parts.length - 1].compound;
