// The living design rules the page gate judges. Each check reads the element tree and the
// computed styles and reports through `add(finding)`. A finding is
// { rule, level: 'error' | 'warn', file, line, detail, by }; `by` names the cause, so one cause seen
// at three widths is one finding.
//
// Rules: no-uppercase, caps-text, tracked-label (warn: tracked-text), label-above-heading,
// body-text-16 (warn: small-text), glass-nothing-behind, coverage.

import { stringify } from './page-css.mjs';
import { HEADINGS, ownText, allText, wordsOf, elementChildren, parentElement, previousElement, describe } from './page-html.mjs';
import { subjectOf } from './page-select.mjs';
import { substituteVars, evalLength, alphaOf, readBackground } from './page-values.mjs';
import { applies, generatedContent, readFontSize, ROOT_FONT_PX } from './page-cascade.mjs';

export const BODY_TEXT_MIN_PX = 16;
const PX_TOLERANCE = 0.05;
// Body text: a paragraph-like element, inline text inside one, or any element holding a
// sentence's worth of words of its own. Navigation, controls and code are interface, not body.
const PROSE_TAGS = new Set(['p', 'li', 'dd', 'blockquote']);
const PROSE_INLINE = new Set(['span', 'a', 'em', 'strong', 'b', 'i', 'u', 's', 'mark', 'q', 'cite', 'ins', 'del', 'font', 'time', 'abbr']);
const PROSE_WORDS = 8;
const NOT_PROSE = new Set(['code', 'pre', 'kbd', 'samp', 'sup', 'sub', 'button', 'select', 'textarea', 'option', 'svg', 'math', 'nav', 'menu']);
const NOT_COPY = new Set(['code', 'pre', 'kbd', 'samp', 'abbr', 'svg', 'math', 'script', 'style']);

const LABEL_TAGS = new Set(['small', 'label', 'legend', 'figcaption', 'caption', 'th', 'dt']);
const LABEL_WORDS = new Set(['eyebrow', 'kicker', 'overline', 'label', 'badge', 'chip', 'pill', 'tag', 'pretitle',
  'supertitle', 'overtitle', 'category', 'caption', 'meta', 'stamp']);
const LABEL_MAX_WORDS = 8;
// A short standalone line: the shape an eyebrow has when its class name says nothing.
const SHORT_TEXT_TAGS = new Set(['p', 'span', 'div', 'small', 'strong', 'em', 'b', 'i', 'time', 'label']);
const SHORT_INLINE_CHILDREN = new Set(['span', 'strong', 'em', 'b', 'i', 'small', 'abbr', 'time', 'mark']);
const SHORT_MAX_WORDS = 5;
const SHORT_MAX_CHARS = 40;
const INTERACTIVE = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary']);
const MEDIA_TAGS = new Set(['img', 'picture', 'video', 'canvas', 'svg', 'iframe', 'object', 'embed']);
const CAPS_VALUES = new Set(['small-caps', 'all-small-caps', 'petite-caps', 'all-petite-caps', 'unicase']);
const CAPS_MIN_WORDS = 2;
const CAPS_MIN_LETTERS = 10;
const OUT_OF_FLOW = new Set(['absolute', 'fixed']);
const PINNED = new Set(['fixed', 'sticky']);
const QUOTE_WORDS = 6;

const px = (value) => `${Number(value.toFixed(2))}px`;
const quote = (text) => {
  const words = text.split(/\s+/);
  return `"${words.slice(0, QUOTE_WORDS).join(' ')}${words.length > QUOTE_WORDS ? ' ...' : ''}"`;
};
const nameParts = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
const namesLabel = (names) => names.some((name) => nameParts(name).some((part) => LABEL_WORDS.has(part)));
const sourceText = (source) => {
  if (!source) return 'the inherited default';
  if (source.browserDefault) return `the browser default for <${source.browserDefault}>`;
  return `${source.selector} (${source.file}:${source.line})`;
};
const within = (el, tags) => {
  for (let node = el; node; node = parentElement(node)) if (tags.has(node.tag)) return true;
  return false;
};
const hasDescendant = (el, tags) => elementChildren(el).some((child) => tags.has(child.tag) || hasDescendant(child, tags));

function namedLabel(el) {
  const names = [...(el.attrs.class ?? '').split(/\s+/), el.attrs.id ?? ''].filter(Boolean);
  return namesLabel(names) && wordsOf(allText(el)).length <= LABEL_MAX_WORDS;
}

function shortLine(el) {
  if (!SHORT_TEXT_TAGS.has(el.tag) || HEADINGS.has(el.tag)) return false;
  if (!elementChildren(el).every((child) => SHORT_INLINE_CHILDREN.has(child.tag))) return false;
  if (within(el, INTERACTIVE) || hasDescendant(el, new Set([...INTERACTIVE, ...MEDIA_TAGS]))) return false;
  const text = allText(el);
  const count = wordsOf(text).length;
  return count >= 1 && count <= SHORT_MAX_WORDS && text.length <= SHORT_MAX_CHARS && !/[.?!…]$/.test(text);
}

export const isLabel = (el) => (LABEL_TAGS.has(el.tag) || namedLabel(el) || shortLine(el)) && Boolean(allText(el));

// --- checks that need no element -------------------------------------------------------------

// Every ident a value can take once var() is replaced by any definition of the property.
function possibleIdents(tokens, definitions, missing, depth = 0) {
  const out = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.type === 'ident') out.add(t.value.toLowerCase());
    if (t.type !== 'function' || t.value !== 'var') continue;
    const name = tokens.slice(i + 1).find((u) => u.type !== 'ws');
    const defs = name?.type === 'ident' ? definitions.get(name.value) ?? [] : [];
    const hasFallback = tokens.slice(i + 1, tokens.findIndex((u, k) => k > i && u.type === ')')).some((u) => u.type === 'comma');
    if (!defs.length && !hasFallback) missing.add(name?.value ?? 'var()');
    if (depth < 4) for (const def of defs) for (const word of possibleIdents(def, definitions, missing, depth + 1)) out.add(word);
  }
  return out;
}

const CASE_PROPS = new Set(['text-transform', 'font-variant', 'font-variant-caps', 'font']);

// `declarations` is every declaration in every sheet and style attribute, matched or not: a rule
// that writes capitals has no reason to exist on the page, so it fails wherever it sits.
export function checkDeclarations(declarations, add) {
  const definitions = new Map();
  for (const { decl } of declarations) {
    if (!decl.prop.startsWith('--')) continue;
    if (!definitions.has(decl.prop)) definitions.set(decl.prop, []);
    definitions.get(decl.prop).push(decl.value);
  }
  for (const { decl, selectorText, file, line } of declarations) {
    if (!CASE_PROPS.has(decl.prop)) continue;
    const missing = new Set();
    const idents = possibleIdents(decl.value, definitions, missing);
    const where = `${selectorText} { ${decl.prop}: ${stringify(decl.value)} }`;
    if (decl.prop === 'text-transform' && idents.has('uppercase')) {
      add({ rule: 'no-uppercase', level: 'error', file, line, detail: `${where} sets text in capitals; write sentence case in the markup and drop the transform` });
    } else if (decl.prop !== 'text-transform' && [...idents].some((word) => CAPS_VALUES.has(word))) {
      add({ rule: 'no-uppercase', level: 'error', file, line, detail: `${where} renders lowercase letters as capitals` });
    } else if (missing.size && decl.prop !== 'font') {
      add({ rule: 'coverage', level: 'error', file, line, detail: `${where} reads ${[...missing].join(', ')}, which is not defined in any stylesheet the gate read` });
    }
  }
  for (const { decl, selectorText, file, line } of declarations) {
    if (decl.prop !== 'content') continue;
    const text = decl.value.filter((t) => t.type === 'string').map((t) => t.value).join(' ');
    if (typedInCapitals(text)) {
      add({ rule: 'caps-text', level: 'error', file, line, detail: `${selectorText} writes copy in capitals from CSS: ${quote(text)}` });
    }
  }
}

function typedInCapitals(text) {
  const letters = text.replace(/[^\p{L}]/gu, '');
  return wordsOf(text).length >= CAPS_MIN_WORDS && letters.length >= CAPS_MIN_LETTERS
    && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}

// --- checks on a page ------------------------------------------------------------------------

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()];
}

const placeOf = (page, el, source) => (source?.file ? { file: source.file, line: source.line } : { file: page.file, line: page.line(el.pos) });
const sourceKey = (source) => (source ? `${source.file}:${source.line}:${source.selector ?? source.browserDefault}` : 'inherited');

function checkBodyText(page, styles, add) {
  const small = [];
  for (const el of page.elements) {
    const style = styles.get(el);
    if (style.hidden || within(el, NOT_PROSE)) continue;
    const count = wordsOf(ownText(el)).length;
    const inProse = PROSE_INLINE.has(el.tag) && within(el, PROSE_TAGS);
    if (!count || !(PROSE_TAGS.has(el.tag) || inProse || count >= PROSE_WORDS)) continue;
    if (!style.fontSizeKnown) {
      add({ rule: 'coverage', level: 'error', ...placeOf(page, el, style.fontSizeSource),
        detail: `the font size of ${describe(el)} cannot be resolved (set by ${sourceText(style.fontSizeSource)})` });
    } else if (style.fontSize < BODY_TEXT_MIN_PX - PX_TOLERANCE) small.push({ el, style });
  }
  const cause = ({ style }) => `${sourceKey(style.fontSizeSource)}|${px(style.fontSize)}`;
  for (const group of groupBy(small, cause)) {
    const { el, style } = group[0];
    add({ rule: 'body-text-16', level: 'error', by: cause(group[0]), ...placeOf(page, el, style.fontSizeSource),
      detail: `${group.length} body text element(s) compute to ${px(style.fontSize)}, under the ${BODY_TEXT_MIN_PX}px floor: ${describe(el)} ${quote(ownText(el))}; size set by ${sourceText(style.fontSizeSource)}` });
  }
}

function checkTracking(page, styles, add) {
  const tracked = [];
  for (const el of page.elements) {
    const style = styles.get(el);
    if (style.hidden || within(el, NOT_COPY) || !ownText(el)) continue;
    if (!style.letterSpacingKnown) {
      add({ rule: 'coverage', level: 'error', ...placeOf(page, el, style.letterSpacingSource),
        detail: `the letter-spacing of ${describe(el)} cannot be resolved (set by ${sourceText(style.letterSpacingSource)})` });
    } else if (style.letterSpacing > 0.001) tracked.push({ el, style, label: isLabel(el) });
  }
  for (const group of groupBy(tracked, ({ style, label }) => `${sourceKey(style.letterSpacingSource)}|${label}`)) {
    const { el, style, label } = group[0];
    const base = { ...placeOf(page, el, style.letterSpacingSource), by: sourceKey(style.letterSpacingSource) };
    const what = `${describe(el)} ${quote(allText(el))}; set by ${sourceText(style.letterSpacingSource)}`;
    if (label) add({ rule: 'tracked-label', level: 'error', ...base, detail: `positive letter-spacing (${px(style.letterSpacing)}) on ${group.length} label(s): ${what}` });
    else add({ rule: 'tracked-text', level: 'warn', ...base, detail: `positive letter-spacing (${px(style.letterSpacing)}) on ${group.length} element(s): ${what}` });
  }
}

const isHeading = (el) => HEADINGS.has(el.tag) || el.attrs.role === 'heading';

const SECTION_ROOTS = new Set(['body', 'html', 'main', 'section', 'article']);

// The element a reader sees directly above the heading. When the heading opens its wrapper, the
// wrapper's own predecessor is what sits above it; single-child wrappers are looked through.
function elementAbove(heading, isHidden) {
  let node = heading;
  let above = previousElement(node, isHidden);
  const shows = (c) => (c.tag ? !isHidden(c) : Boolean(c.text.trim()));
  const visible = (el) => elementChildren(el).filter(shows);
  const opensParent = (el) => !el.parent.children.slice(0, el.parent.children.indexOf(el)).some(shows);
  while (!above && opensParent(node) && parentElement(node) && !SECTION_ROOTS.has(node.parent.tag)) {
    node = node.parent;
    above = previousElement(node, isHidden);
  }
  while (above && !ownText(above) && visible(above).length === 1) [above] = visible(above);
  return above;
}

function checkLabelAboveHeading(page, styles, active, add) {
  for (const heading of page.elements) {
    if (!isHeading(heading) || styles.get(heading).hidden) continue;
    const isHidden = (el) => styles.get(el).hidden;
    const above = elementAbove(heading, isHidden);
    const title = quote(allText(heading));
    if (above && !isHeading(above) && !styles.get(above).hidden && allText(above)
      && (above.tag === 'small' || namedLabel(above) || shortLine(above))) {
      add({ rule: 'label-above-heading', level: 'error', file: page.file, line: page.line(above.pos),
        detail: `${describe(above)} ${quote(allText(above))} sits directly above ${describe(heading)} ${title}; let the heading open the section` });
    }
    const first = heading.children.find((child) => (child.tag ? !isHidden(child) : child.text.trim()));
    if (first?.tag && (first.tag === 'small' || namedLabel(first)) && allText(first) && allText(first) !== allText(heading)) {
      add({ rule: 'label-above-heading', level: 'error', file: page.file, line: page.line(first.pos),
        detail: `${describe(first)} ${quote(allText(first))} opens ${describe(heading)} ${title} as a label inside the heading` });
    }
    const before = generatedContent(heading, active, styles.get(heading), 'before');
    const text = before && writtenText(before.tokens);
    if (text) {
      add({ rule: 'label-above-heading', level: 'error', file: before.source.file, line: before.source.line,
        detail: `${before.source.selector} writes "${text}" in front of ${describe(heading)} ${title} from CSS` });
    }
  }
}

// The words in a `content` value, or null when it holds none.
function writtenText(tokens) {
  const text = tokens.filter((t) => t.type === 'string').map((t) => t.value).join(' ').trim();
  return /\p{L}/u.test(text) ? text : null;
}

const contentDecl = (rule) => rule.decls.findLast((d) => d.prop === 'content' || d.prop === 'all');

const paints = (el, style) => MEDIA_TAGS.has(el.tag) || style.background.image === true;
const isAncestor = (maybe, el) => {
  for (let node = parentElement(el); node; node = parentElement(node)) if (node === maybe) return true;
  return false;
};

// What can show through the pane: 'page' (pinned or top-layer), 'painted', 'unreadable', or null.
// An ancestor with an opaque flat fill is a wall: nothing painted above or outside it shows.
function backdropOf(el, style, page, styles) {
  if (PINNED.has(style.position)) return 'page';
  let unreadable = false;
  let wall = null;
  for (let node = el; node; node = parentElement(node)) {
    if (node.tag === 'dialog' || node.attrs.popover !== undefined) return 'page';
    if (node === el || wall) continue;
    const { image, alpha } = styles.get(node).background;
    if (image === true) return 'painted';
    if (image === null) unreadable = true;
    else if (alpha === 1) wall = node;
  }
  // An earlier element that paints can lie under the pane when either side is lifted out of flow
  // below their common ancestor, or when both share one grid cell.
  const lifted = (from, other) => {
    for (let node = from; node && !isAncestor(node, other); node = parentElement(node)) {
      if (OUT_OF_FLOW.has(styles.get(node).position)) return true;
    }
    return false;
  };
  for (const other of page.elements) {
    if (other.index >= el.index) break;
    const otherStyle = styles.get(other);
    if (otherStyle.hidden || isAncestor(other, el) || !paints(other, otherStyle)) continue;
    if (wall && !isAncestor(wall, other)) continue;
    if (lifted(el, other) || lifted(other, el)) return 'painted';
    if (style.gridArea && other.parent === el.parent && otherStyle.gridArea === style.gridArea) return 'painted';
  }
  return unreadable ? 'unreadable' : null;
}

function checkGlass(page, styles, add) {
  const opaque = [];
  const bare = [];
  for (const el of page.elements) {
    const style = styles.get(el);
    if (style.hidden || style.backdrop.state === 'none') continue;
    const place = placeOf(page, el, style.backdrop.source);
    if (style.backdrop.state === 'unknown') {
      add({ rule: 'coverage', level: 'error', ...place, detail: `the backdrop-filter of ${describe(el)} cannot be resolved (set by ${sourceText(style.backdrop.source)})` });
      continue;
    }
    const { image, alpha } = style.background;
    if (image === false && alpha === 1) { opaque.push({ el, style }); continue; }
    if (image === null || (image === false && alpha === null)) {
      add({ rule: 'coverage', level: 'error', ...placeOf(page, el, style.backgroundSource), detail: `the background of the glass pane ${describe(el)} cannot be read, so the gate cannot tell whether the blur shows through` });
      continue;
    }
    const behind = backdropOf(el, style, page, styles);
    if (behind === 'unreadable') {
      add({ rule: 'coverage', level: 'error', ...place, detail: `an ancestor background of the glass pane ${describe(el)} cannot be read, so the gate cannot tell what is behind it` });
    } else if (!behind) bare.push({ el, style });
  }
  for (const group of groupBy(opaque, ({ style }) => sourceKey(style.backdrop.source))) {
    const { el, style } = group[0];
    add({ rule: 'glass-nothing-behind', level: 'error', ...placeOf(page, el, style.backdrop.source),
      detail: `backdrop-filter on ${group.length} element(s) whose own background is opaque, so nothing shows through: ${describe(el)}; set by ${sourceText(style.backdrop.source)}` });
  }
  for (const group of groupBy(bare, ({ style }) => sourceKey(style.backdrop.source))) {
    const { el, style } = group[0];
    add({ rule: 'glass-nothing-behind', level: 'error', ...placeOf(page, el, style.backdrop.source),
      detail: `backdrop-filter on ${group.length} element(s) with nothing behind: ${describe(el)} has no ancestor that paints an image or gradient and no positioned layer under it, so the blur only has a flat colour to work on; set by ${sourceText(style.backdrop.source)}` });
  }
}

const NEW_LINE = new Set(['br', 'hr']);
// An element that carries on its parent's line of text, so a sentence can run through it.
function runsInline(el, styles) {
  const { display } = styles.get(el);
  const around = parentElement(el) && styles.get(parentElement(el)).display;
  return (PROSE_INLINE.has(el.tag) || el.tag === 'small') && (!display || display === 'inline' || display === 'contents')
    && !/flex|grid/.test(around ?? '');
}

// The lines of copy that start in `block`, each read straight through its inline elements.
function linesOf(block, styles) {
  const lines = [{ text: '', from: new Set() }];
  (function read(el) {
    for (const child of el.children) {
      const line = lines[lines.length - 1];
      if (!child.tag) { line.text += child.text; line.from.add(el); continue; }
      if (styles.get(child).hidden || NOT_COPY.has(child.tag)) continue;
      if (runsInline(child, styles)) read(child);
      else if (NEW_LINE.has(child.tag) || allText(child)) lines.push({ text: '', from: new Set() });
    }
  }(block));
  return lines;
}

function checkCapsText(page, styles, add) {
  const reported = new Set();
  const report = (el, text) => {
    reported.add(el);
    add({ rule: 'caps-text', level: 'error', file: page.file, line: page.line(el.pos), detail: `${describe(el)} is typed in capitals: ${quote(text)}; write it in sentence case` });
  };
  for (const el of page.elements) {
    if (styles.get(el).hidden || within(el, NOT_COPY)) continue;
    const text = ownText(el);
    if (typedInCapitals(text)) report(el, text);
  }
  for (const el of page.elements) {
    if (styles.get(el).hidden || within(el, NOT_COPY) || runsInline(el, styles)) continue;
    for (const { text, from } of linesOf(el, styles)) {
      const line = text.replace(/\s+/g, ' ').trim();
      if (typedInCapitals(line) && ![...from].some((part) => reported.has(part))) report(el, line);
    }
  }
}

export function checkPage(page, computed, add) {
  const { styles, active, unknownConditions } = computed;
  reportUnknownConditions(unknownConditions, add);
  checkCapsText(page, styles, add);
  checkBodyText(page, styles, add);
  checkTracking(page, styles, add);
  checkLabelAboveHeading(page, styles, active, add);
  checkGlass(page, styles, add);
}

function reportUnknownConditions(unknownConditions, add) {
  for (const { rule, reason } of unknownConditions) {
    add({ rule: 'coverage', level: 'error', file: rule.file, line: rule.line, detail: `${rule.selectorText} sits under ${reason}, which this gate cannot evaluate` });
  }
}

export function checkSelectors(flat, add) {
  for (const rule of flat) {
    if (!rule.unsupported.length) continue;
    add({ rule: 'coverage', level: 'error', file: rule.file, line: rule.line,
      detail: `selector "${rule.selectorText}" uses ${[...new Set(rule.unsupported)].join(', ')}, which this gate does not match` });
  }
}

// --- checks on a stylesheet with no page ------------------------------------------------------
// A stylesheet alone proves less: which element a class lands on is decided by the page. So
// font sizes are judged for html, body and bare prose tags only, labels are recognised by tag
// or name, and glass that depends on the page is a coverage error instead of a pass.

const bare = (compound) => !compound.id && !compound.classes.length && !compound.attrs.length;
const isRootSubject = (c) => bare(c) && (c.tag === 'html' || c.pseudos.some((p) => p.name === 'root'));
const subjectKind = (c) => {
  if (isRootSubject(c)) return 'root';
  if (!bare(c) || c.pseudos.length) return null;
  if (c.tag === 'body') return 'body';
  return c.tag === null || PROSE_TAGS.has(c.tag) ? 'prose' : null;
};
const sizeDecl = (rule) => rule.decls.findLast((d) => d.prop === 'font-size' || d.prop === 'font' || d.prop === 'all');

export function checkStylesheet(flat, vp, add) {
  const live = [];
  const unknown = [];
  for (const rule of flat) {
    const verdict = applies(rule, vp);
    if (verdict === true) live.push(rule); else if (verdict !== false) unknown.push({ rule, reason: verdict });
  }
  reportUnknownConditions(unknown, add);

  const vars = Object.create(null);
  for (const rule of live) {
    if (!rule.selectors.some((s) => s.parts.length === 1 && ['root', 'body', 'prose'].includes(subjectKind(subjectOf(s))))) continue;
    for (const decl of rule.decls) if (decl.prop.startsWith('--')) vars[decl.prop] = decl.value;
  }
  const lookup = (name) => vars[name] ?? null;
  const env = { rem: ROOT_FONT_PX, vw: vp.w, vh: vp.h };
  // Custom properties read here are the ones set on html, :root, body or a bare tag.
  const sizeOf = (decl, em) => readFontSize(decl, lookup, { ...env, em, pct: em });
  // The root size is the rem base, and the body inherits it unless a body rule sets its own.
  const base = { root: ROOT_FONT_PX, body: ROOT_FONT_PX, bodySet: false };
  for (const kind of ['root', 'body']) {
    for (const rule of live) {
      const decl = sizeDecl(rule);
      if (!decl || !rule.selectors.some((s) => s.parts.length === 1 && !s.pseudoElement && subjectKind(subjectOf(s)) === kind)) continue;
      const size = sizeOf(decl, kind === 'root' ? ROOT_FONT_PX : base.root);
      if (size && size !== 'inherit') { base[kind] = size.px; base.bodySet ||= kind === 'body'; }
    }
    if (kind === 'root') { env.rem = base.root; base.body = base.root; }
  }

  for (const rule of live) {
    const place = { file: rule.file, line: rule.line };
    const subjects = rule.selectors.filter((s) => !s.pseudoElement).map(subjectOf);
    for (const decl of rule.decls) {
      const shown = `${rule.selectorText} { ${decl.prop}: ${stringify(decl.value)} }`;
      if (decl.prop === 'letter-spacing') stylesheetTracking(decl, subjects, shown, place, lookup, env, add);
      if (decl === sizeDecl(rule)) stylesheetFontSize(decl, subjects, shown, place, sizeOf, base, add);
      if (decl.prop === 'backdrop-filter' || decl.prop === '-webkit-backdrop-filter') stylesheetGlass(rule, decl, shown, place, lookup, add);
    }
    // Without a page, only a later rule with the same selector is known to replace this one.
    const last = live.findLast((other) => other.selectorText === rule.selectorText && contentDecl(other)) === rule;
    const writes = last && rule.selectors.some((s) => s.pseudoElement === 'before' && HEADINGS.has(subjectOf(s).tag));
    const text = writes && writtenText(substituteVars(contentDecl(rule).value, lookup) ?? []);
    if (text) add({ rule: 'label-above-heading', level: 'error', ...place, detail: `${rule.selectorText} writes "${text}" in front of the heading text from CSS` });
  }
}

function stylesheetTracking(decl, subjects, shown, place, lookup, env, add) {
  const tokens = substituteVars(decl.value, lookup);
  const word = tokens && stringify(tokens).toLowerCase();
  if (['normal', 'inherit', 'initial', 'unset', '0'].includes(word)) return;
  const size = tokens && evalLength(tokens, { ...env, em: ROOT_FONT_PX, pct: ROOT_FONT_PX });
  if (!size) { add({ rule: 'coverage', level: 'error', ...place, detail: `${shown} cannot be resolved` }); return; }
  if (size.px <= 0) return;
  const label = subjects.some((c) => LABEL_TAGS.has(c.tag) || namesLabel([...c.classes, c.id ?? ''].filter(Boolean)));
  if (label) add({ rule: 'tracked-label', level: 'error', ...place, detail: `${shown} puts positive letter-spacing on a label` });
  else add({ rule: 'tracked-text', level: 'warn', ...place, detail: `${shown} adds positive letter-spacing; whether it lands on a label is decided on the page` });
}

function stylesheetFontSize(decl, subjects, shown, place, sizeOf, base, add) {
  const kinds = new Set(subjects.map(subjectKind));
  // html { font-size: 62.5% } with body { font-size: 1.6rem } is a sound pattern: the root size
  // is judged only when nothing else sets the size the body text inherits.
  if (base.bodySet) kinds.delete('root');
  const kind = ['root', 'body', 'prose'].find((k) => kinds.has(k));
  const size = sizeOf(decl, kind === 'root' ? ROOT_FONT_PX : kind === 'body' ? base.root : base.body);
  if (size === 'inherit') return;
  if (kind && !size) add({ rule: 'coverage', level: 'error', ...place, detail: `${shown} cannot be resolved` });
  if (!size || size.px >= BODY_TEXT_MIN_PX - PX_TOLERANCE) return;
  if (kind) {
    const assumed = size.relative && kind === 'prose' ? ` (assuming it inherits the ${px(base.body)} body size)` : '';
    add({ rule: 'body-text-16', level: 'error', ...place, detail: `${shown} computes to ${px(size.px)}${assumed}, under the ${BODY_TEXT_MIN_PX}px floor for body text` });
  } else if (!size.relative) {
    add({ rule: 'small-text', level: 'warn', ...place, detail: `${shown} is ${px(size.px)}; whether it lands on body text is decided on the page` });
  }
}

function stylesheetGlass(rule, decl, shown, place, lookup, add) {
  const tokens = substituteVars(decl.value, lookup);
  if (!tokens) { add({ rule: 'coverage', level: 'error', ...place, detail: `${shown} cannot be resolved` }); return; }
  if (['none', 'initial', 'unset', 'inherit'].includes(stringify(tokens).toLowerCase())) return;
  const value = (prop) => {
    const found = rule.decls.findLast((d) => d.prop === prop);
    return found ? substituteVars(found.value, lookup) : null;
  };
  const position = value('position');
  const topLayer = rule.selectors.some((s) => s.pseudoElement === 'backdrop' || subjectOf(s).tag === 'dialog' || subjectOf(s).attrs.some((a) => a.name === 'popover'));
  if (topLayer || (position && PINNED.has(stringify(position).toLowerCase()))) return;
  const shorthand = value('background');
  const colour = value('background-color');
  const image = value('background-image');
  const hasImage = (shorthand && readBackground(shorthand, true).image) || (image && readBackground(image, false).image);
  const alpha = colour ? alphaOf(colour) : shorthand ? readBackground(shorthand, true).alpha : null;
  if (!hasImage && alpha === 1) {
    add({ rule: 'glass-nothing-behind', level: 'error', ...place, detail: `${shown} sits on a rule whose own background is opaque, so nothing shows through` });
    return;
  }
  add({ rule: 'coverage', level: 'error', ...place, detail: `${shown}: what sits behind this pane is decided by the page, so run the gate on the HTML that loads this stylesheet` });
}
