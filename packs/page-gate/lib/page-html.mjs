// HTML tokenizer and tree builder for the page gate. Dependency-free.
//
// Builds the element tree a browser would for ordinary pages: raw-text elements, void
// elements, the implied end tags that matter for layout (p, li, dt/dd, table parts, headings)
// and foreign content with self-closing tags. It does not run the adoption agency algorithm.
// Whatever it cannot finish reading (an unterminated comment, tag, quote or raw-text element)
// is returned in `issues`; the gate reports every issue as a coverage error.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes']);
const DECODED_RAW = new Set(['textarea', 'title']);
const FOREIGN = new Set(['svg', 'math']);
export const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'figcaption',
  'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav',
  'ol', 'p', 'pre', 'section', 'table', 'ul']);
const SCOPE = ['button', 'table', 'td', 'th', 'caption', 'html', 'body', 'template', 'object', 'svg', 'math'];
const P_SCOPE = new Set(SCOPE);
const LIST_SCOPE = new Set([...SCOPE, 'ul', 'ol', 'menu']);
const DL_SCOPE = new Set([...SCOPE, 'dl']);
const TABLE_SCOPE = new Set(['table', 'template', 'html']);
const ROW_SCOPE = new Set(['tr', 'table', 'template', 'html']);
const SELECT_SCOPE = new Set(['select', 'datalist', 'template', 'html']);
const SECTIONS = ['thead', 'tbody', 'tfoot'];
const HEAD_CONTENT = new Set(['base', 'link', 'meta', 'title', 'style', 'script', 'noscript', 'template']);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
  hellip: '…', copy: '©', rarr: '→', larr: '←', middot: '·', bull: '•', times: '×' };

export function decodeEntities(s) {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body) => {
    if (body[0] !== '#') return ENTITIES[body] ?? whole;
    const point = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
}

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

function readAttributes(text, start, issues, tag, tagPos) {
  const attrs = {};
  const n = text.length;
  let j = start;
  while (j < n) {
    while (j < n && isSpace(text[j])) j += 1;
    if (text[j] === '>') return { attrs, end: j + 1, selfClosing: false };
    if (text[j] === '/') {
      if (text[j + 1] === '>') return { attrs, end: j + 2, selfClosing: true };
      j += 1;
      continue;
    }
    let k = j;
    while (k < n && !isSpace(text[k]) && text[k] !== '=' && text[k] !== '/' && text[k] !== '>') k += 1;
    if (k === j) { j += 1; continue; }
    const name = text.slice(j, k).toLowerCase();
    j = k;
    while (j < n && isSpace(text[j])) j += 1;
    let value = '';
    if (text[j] === '=') {
      j += 1;
      while (j < n && isSpace(text[j])) j += 1;
      const quote = text[j];
      if (quote === '"' || quote === "'") {
        const close = text.indexOf(quote, j + 1);
        if (close < 0) {
          issues.push({ pos: tagPos, message: `attribute ${name} on <${tag}> has no closing quote` });
          return null;
        }
        value = text.slice(j + 1, close);
        j = close + 1;
      } else {
        k = j;
        while (k < n && !isSpace(text[k]) && text[k] !== '>') k += 1;
        value = text.slice(j, k);
        j = k;
      }
    }
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  issues.push({ pos: tagPos, message: `<${tag}> tag is never closed` });
  return null;
}

export function parseHtml(text) {
  const issues = [];
  const doc = { tag: '#document', attrs: {}, children: [], parent: null, pos: 0 };
  const stack = [doc];
  const n = text.length;
  let i = 0;

  const top = () => stack[stack.length - 1];
  const inForeign = () => stack.some((e) => FOREIGN.has(e.tag));
  // </head> is optional: the first thing that cannot live in the head ends it.
  function endHead(tag) {
    const at = stack.findIndex((e) => e.tag === 'head');
    if (at < 0 || stack.some((e) => e.tag === 'template')) return;
    if (tag === 'body' || (at === stack.length - 1 && !HEAD_CONTENT.has(tag))) stack.length = at;
  }
  const addText = (value, pos) => {
    if (!value) return;
    if (value.trim()) endHead('#text');
    top().children.push({ text: value, parent: top(), pos });
  };
  // Pops up to and including the nearest open `tag`, unless a scope boundary is met first.
  function closeTo(tag, scope) {
    for (let k = stack.length - 1; k > 0; k -= 1) {
      if (stack[k].tag === tag) { stack.length = k; return; }
      if (scope.has(stack[k].tag)) return;
    }
  }
  function impliedEnds(tag) {
    if (CLOSES_P.has(tag)) closeTo('p', P_SCOPE);
    if (tag === 'li') closeTo('li', LIST_SCOPE);
    if (tag === 'dt' || tag === 'dd') { closeTo('dd', DL_SCOPE); closeTo('dt', DL_SCOPE); }
    if (tag === 'option' || tag === 'optgroup') closeTo('option', SELECT_SCOPE);
    if (tag === 'optgroup') closeTo('optgroup', SELECT_SCOPE);
    if (tag === 'td' || tag === 'th') { closeTo('td', ROW_SCOPE); closeTo('th', ROW_SCOPE); }
    if (tag === 'tr') closeTo('tr', TABLE_SCOPE);
    if (SECTIONS.includes(tag)) for (const s of SECTIONS) closeTo(s, TABLE_SCOPE);
    if (HEADINGS.has(tag) && HEADINGS.has(top().tag)) stack.pop();
  }
  function open(tag, attrs, pos, selfClosing) {
    const foreign = inForeign();
    if (!foreign) { endHead(tag); impliedEnds(tag); }
    const el = { tag, attrs, children: [], parent: top(), pos };
    top().children.push(el);
    const leaf = foreign || FOREIGN.has(tag) ? selfClosing : VOID.has(tag);
    if (!leaf) stack.push(el);
    return leaf ? null : el;
  }
  function close(tag) {
    for (let k = stack.length - 1; k > 0; k -= 1) {
      if (stack[k].tag === tag) { stack.length = k; return; }
    }
  }
  function readRawText(el) {
    const rest = text.slice(i);
    const end = new RegExp(`</${el.tag}(?=[\\s/>])`, 'i').exec(rest);
    const raw = end ? rest.slice(0, end.index) : rest;
    if (raw) el.children.push({ text: DECODED_RAW.has(el.tag) ? decodeEntities(raw) : raw, parent: el, pos: i });
    if (top() === el) stack.pop();
    if (!end) { issues.push({ pos: el.pos, message: `<${el.tag}> is never closed` }); i = n; return; }
    const gt = text.indexOf('>', i + end.index);
    i = gt < 0 ? n : gt + 1;
  }

  while (i < n) {
    const lt = text.indexOf('<', i);
    if (lt < 0) { addText(decodeEntities(text.slice(i)), i); break; }
    if (lt > i) addText(decodeEntities(text.slice(i, lt)), i);
    i = lt;
    const next = text[i + 1] ?? '';
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      if (end < 0) { issues.push({ pos: i, message: 'a comment is never closed' }); break; }
      i = end + 3;
    } else if (next === '!' || next === '?') {
      const end = text.indexOf('>', i);
      if (end < 0) { issues.push({ pos: i, message: 'a declaration is never closed' }); break; }
      i = end + 1;
    } else if (next === '/') {
      const end = text.indexOf('>', i);
      if (end < 0) { issues.push({ pos: i, message: 'an end tag is never closed' }); break; }
      close(text.slice(i + 2, end).trim().split(/\s/)[0].toLowerCase());
      i = end + 1;
    } else if (!/[A-Za-z]/.test(next)) {
      addText('<', i);
      i += 1;
    } else {
      let j = i + 1;
      while (j < n && !isSpace(text[j]) && text[j] !== '/' && text[j] !== '>') j += 1;
      const tag = text.slice(i + 1, j).toLowerCase();
      const read = readAttributes(text, j, issues, tag, i);
      if (!read) break;
      const el = open(tag, read.attrs, i, read.selfClosing);
      i = read.end;
      if (el && RAW_TEXT.has(tag)) readRawText(el);
    }
  }

  const html = ensureRoot(doc);
  const elements = [];
  (function index(el, inert) {
    el.index = elements.length;
    el.inert = inert;
    elements.push(el);
    for (const child of el.children) if (child.tag) index(child, inert || el.tag === 'template');
  }(html, false));
  return { root: html, elements, issues };
}

// Guarantees <html> and <body>, so `html`, `:root` and `body` selectors have something to match.
function ensureRoot(doc) {
  const make = (tag, parent) => ({ tag, attrs: {}, children: [], parent, pos: 0 });
  let html = doc.children.find((c) => c.tag === 'html');
  if (!html) {
    html = make('html', doc);
    html.children = doc.children;
    for (const child of html.children) child.parent = html;
    doc.children = [html];
  }
  if (!html.children.some((c) => c.tag === 'body')) {
    const body = make('body', html);
    const head = html.children.filter((c) => c.tag === 'head');
    body.children = html.children.filter((c) => c.tag !== 'head');
    for (const child of body.children) child.parent = body;
    html.children = [...head, body];
  }
  return html;
}

export const elementChildren = (el) => el.children.filter((c) => c.tag);
export const parentElement = (el) => (el.parent && el.parent.tag !== '#document' ? el.parent : null);
const squash = (s) => s.replace(/\s+/g, ' ').trim();

// Text that sits directly inside the element, not inside its child elements.
export function ownText(el) {
  return squash(el.children.filter((c) => !c.tag).map((c) => c.text).join(' '));
}

export function allText(el) {
  const parts = [];
  (function walk(node) {
    for (const child of node.children) {
      if (!child.tag) parts.push(child.text);
      else if (!RAW_TEXT.has(child.tag) || DECODED_RAW.has(child.tag)) walk(child);
    }
  }(el));
  return squash(parts.join(' '));
}

export const wordsOf = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

// The element just before `el` among its siblings, or null when text stands between them.
// Siblings for which `skip` is true are looked past.
export function previousElement(el, skip = () => false) {
  const siblings = el.parent?.children ?? [];
  for (let k = siblings.indexOf(el) - 1; k >= 0; k -= 1) {
    if (siblings[k].tag && skip(siblings[k])) continue;
    if (siblings[k].tag) return siblings[k];
    if (siblings[k].text.trim()) return null;
  }
  return null;
}

export function describe(el) {
  const id = el.attrs.id ? `#${el.attrs.id}` : '';
  const cls = (el.attrs.class ?? '').split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('');
  return `<${el.tag}${id}${cls}>`;
}

// rel="preload" as="style" is the usual way to load a stylesheet late; it still styles the page.
export function linksStylesheet(el) {
  if (el.tag !== 'link' || !el.attrs.href || el.attrs.disabled !== undefined) return false;
  const rel = (el.attrs.rel ?? '').toLowerCase().split(/\s+/);
  const late = rel.includes('preload') && (el.attrs.as ?? '').toLowerCase() === 'style';
  return (rel.includes('stylesheet') || late) && !rel.includes('alternate');
}
