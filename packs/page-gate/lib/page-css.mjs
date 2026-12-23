// CSS tokenizer and block parser for the page gate. Dependency-free.
//
// Follows CSS Syntax Level 3 closely enough to read shipped stylesheets: comments, strings,
// escapes, url(), numbers with units, nested blocks, at-rules and CSS nesting. Whatever it
// cannot finish reading (an unterminated comment, string or block) is returned in `issues`;
// the gate reports every issue as a coverage error, never as a pass.

const NAME_START = /[A-Za-z_\u0080-￿]/;
const NAME_CHAR = /[-\w\u0080-￿]/;
const DIGIT = /[0-9]/;
const SPACE = /[ \t\n\r\f]/;
const NUMBER = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/;
const MAX_CODE_POINT = 0x10ffff;
const REPLACEMENT = '�';

export function tokenize(text) {
  const tokens = [];
  const issues = [];
  const n = text.length;
  let i = 0;

  const validEscape = (j) => text[j] === '\\' && j + 1 < n && text[j + 1] !== '\n';
  const startsIdent = (j) => {
    const c = text[j] ?? '';
    if (c === '-') return NAME_START.test(text[j + 1] ?? '') || text[j + 1] === '-' || validEscape(j + 1);
    return NAME_START.test(c) || validEscape(j);
  };
  const startsNumber = (j) => {
    let k = j;
    if (text[k] === '+' || text[k] === '-') k += 1;
    if (text[k] === '.') k += 1;
    return DIGIT.test(text[k] ?? '');
  };
  function readEscape(j) {
    const hex = /^[0-9a-fA-F]{1,6}/.exec(text.slice(j + 1, j + 7));
    if (!hex) return [text[j + 1] ?? '', j + 2];
    let k = j + 1 + hex[0].length;
    if (SPACE.test(text[k] ?? '')) k += 1;
    const point = parseInt(hex[0], 16);
    return [point && point <= MAX_CODE_POINT ? String.fromCodePoint(point) : REPLACEMENT, k];
  }
  function readName(j) {
    let out = '';
    let k = j;
    while (k < n) {
      if (NAME_CHAR.test(text[k])) { out += text[k]; k += 1; continue; }
      if (!validEscape(k)) break;
      const [ch, next] = readEscape(k);
      out += ch;
      k = next;
    }
    return [out, k];
  }
  function readString(quote, pos) {
    let value = '';
    let j = pos + 1;
    while (j < n) {
      const d = text[j];
      if (d === quote) return { value, end: j + 1, closed: true };
      if (d === '\n') break;
      if (d !== '\\') { value += d; j += 1; continue; }
      if (text[j + 1] === '\n') { j += 2; continue; }
      if (j + 1 >= n) { j += 1; break; }
      const [ch, next] = readEscape(j);
      value += ch;
      j = next;
    }
    return { value, end: j, closed: false };
  }
  function readUrl(pos, open) {
    let k = open + 1;
    while (k < n && SPACE.test(text[k])) k += 1;
    if (text[k] === '"' || text[k] === "'") return false;
    const end = text.indexOf(')', k);
    if (end < 0) issues.push({ pos, message: 'unterminated url()' });
    tokens.push({ type: 'url', value: text.slice(k, end < 0 ? n : end).trim(), pos });
    i = end < 0 ? n : end + 1;
    return true;
  }

  while (i < n) {
    const c = text[i];
    const pos = i;
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) issues.push({ pos, message: 'unterminated comment' });
      i = end < 0 ? n : end + 2;
    } else if (SPACE.test(c)) {
      while (i < n && SPACE.test(text[i])) i += 1;
      tokens.push({ type: 'ws', pos });
    } else if (c === '"' || c === "'") {
      const s = readString(c, pos);
      if (!s.closed) issues.push({ pos, message: 'unterminated string' });
      tokens.push({ type: 'string', value: s.value, pos });
      i = s.end;
    } else if (c === '#' && (NAME_CHAR.test(text[i + 1] ?? '') || validEscape(i + 1))) {
      const [name, end] = readName(i + 1);
      tokens.push({ type: 'hash', value: name, pos });
      i = end;
    } else if (text.startsWith('<!--', i)) {
      i += 4;
    } else if (text.startsWith('-->', i)) {
      i += 3;
    } else if (startsNumber(i)) {
      const raw = NUMBER.exec(text.slice(i, i + 80))[0];
      let end = i + raw.length;
      let unit = '';
      if (text[end] === '%') { unit = '%'; end += 1; } else if (startsIdent(end)) {
        const [name, next] = readName(end);
        unit = name.toLowerCase();
        end = next;
      }
      tokens.push({ type: 'num', value: Number(raw), unit, pos });
      i = end;
    } else if (startsIdent(i)) {
      const [name, end] = readName(i);
      if (text[end] !== '(') {
        tokens.push({ type: 'ident', value: name, pos });
        i = end;
      } else if (name.toLowerCase() !== 'url' || !readUrl(pos, end)) {
        tokens.push({ type: 'function', value: name.toLowerCase(), pos });
        i = end + 1;
      }
    } else if (c === '@' && startsIdent(i + 1)) {
      const [name, end] = readName(i + 1);
      tokens.push({ type: 'at', value: name.toLowerCase(), pos });
      i = end;
    } else {
      const type = '{}()[]'.includes(c) ? c : c === ':' ? 'colon' : c === ';' ? 'semi' : c === ',' ? 'comma' : 'delim';
      tokens.push(type === 'delim' ? { type, value: c, pos } : { type, pos });
      i += 1;
    }
  }
  return { tokens, issues };
}

const OPENERS = { '(': ')', '[': ']', '{': '}', function: ')' };

export function trim(tokens) {
  let a = 0;
  let b = tokens.length;
  while (a < b && tokens[a].type === 'ws') a += 1;
  while (b > a && tokens[b - 1].type === 'ws') b -= 1;
  return tokens.slice(a, b);
}

// Splits on a token type at bracket depth zero.
export function splitTop(tokens, type) {
  const parts = [[]];
  const stack = [];
  for (const t of tokens) {
    if (OPENERS[t.type]) stack.push(OPENERS[t.type]);
    else if (stack.length && t.type === stack[stack.length - 1]) stack.pop();
    if (!stack.length && t.type === type) parts.push([]);
    else parts[parts.length - 1].push(t);
  }
  return parts;
}

export function stringify(tokens) {
  return tokens.map((t) => {
    switch (t.type) {
      case 'ws': return ' ';
      case 'ident': case 'delim': return t.value;
      case 'function': return `${t.value}(`;
      case 'at': return `@${t.value}`;
      case 'hash': return `#${t.value}`;
      case 'string': return JSON.stringify(t.value);
      case 'num': return `${t.value}${t.unit}`;
      case 'url': return `url(${t.value})`;
      case 'colon': return ':';
      case 'semi': return ';';
      case 'comma': return ',';
      default: return t.type;
    }
  }).join('').trim();
}

// Parses a stylesheet, or with `inline` the contents of a style attribute.
// Returns { rules, decls, issues }. A style rule is { type: 'style', selector, decls, rules, pos };
// an at-rule is { type: 'at', name, prelude, decls, rules, block, pos }. Declarations written after a
// nested rule keep their place as { type: 'more', decls, pos } among `rules`.
export function parseCss(text, { inline = false } = {}) {
  const { tokens, issues } = tokenize(text);
  let i = 0;

  const skipSpace = () => { while (tokens[i]?.type === 'ws') i += 1; };
  // The first `;`, `{` or `}` at bracket depth zero decides declaration or nested rule.
  function nextStop() {
    const stack = [];
    for (let j = i; j < tokens.length; j += 1) {
      const type = tokens[j].type;
      if (!stack.length && (type === 'semi' || type === '{' || type === '}')) return type;
      if (type === '(' || type === '[' || type === 'function') stack.push(OPENERS[type]);
      else if (stack.length && type === stack[stack.length - 1]) stack.pop();
    }
    return 'eof';
  }
  function readUntil(stops) {
    const out = [];
    const stack = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (!stack.length && stops.includes(t.type)) break;
      if (OPENERS[t.type]) stack.push(OPENERS[t.type]);
      else if (stack.length && t.type === stack[stack.length - 1]) stack.pop();
      out.push(t);
      i += 1;
    }
    return out;
  }
  function declaration() {
    const all = trim(readUntil(['semi', '}']));
    const colon = all.findIndex((t) => t.type === 'colon');
    const name = all[0];
    // A browser drops a declaration it cannot parse, so dropping it here matches the page.
    if (!name || name.type !== 'ident' || colon < 0 || trim(all.slice(1, colon)).length) return null;
    let value = trim(all.slice(colon + 1));
    const tail = value.filter((t) => t.type !== 'ws').slice(-2);
    const important = tail.length === 2 && tail[0].type === 'delim' && tail[0].value === '!'
      && tail[1].type === 'ident' && tail[1].value.toLowerCase() === 'important';
    if (important) value = trim(value.slice(0, value.lastIndexOf(tail[0])));
    const custom = name.value.startsWith('--');
    return { prop: custom ? name.value : name.value.toLowerCase(), value, important, pos: name.pos };
  }
  function atRule() {
    const at = tokens[i];
    i += 1;
    const prelude = trim(readUntil(['{', 'semi', '}']));
    if (tokens[i]?.type !== '{') {
      if (tokens[i]?.type === 'semi') i += 1;
      return { type: 'at', name: at.value, prelude, decls: [], rules: [], block: false, pos: at.pos };
    }
    i += 1;
    return { type: 'at', name: at.value, prelude, ...contents(false), block: true, pos: at.pos };
  }
  function styleRule() {
    const pos = tokens[i].pos;
    const selector = trim(readUntil(['{']));
    i += 1;
    return { type: 'style', selector, ...contents(false), pos };
  }
  function contents(top) {
    const decls = [];
    const rules = [];
    for (;;) {
      skipSpace();
      const t = tokens[i];
      if (!t) {
        if (!top) issues.push({ pos: text.length, message: 'a block is never closed' });
        break;
      }
      if (t.type === '}') { i += 1; if (top) continue; break; }
      if (t.type === 'semi') { i += 1; continue; }
      if (t.type === 'at') { rules.push(atRule()); continue; }
      const custom = t.type === 'ident' && t.value.startsWith('--');
      const stop = custom ? 'semi' : nextStop();
      if (stop === '{') { rules.push(styleRule()); continue; }
      const d = declaration();
      if (!d) continue;
      if (top || !rules.length) { decls.push(d); continue; }
      if (rules[rules.length - 1].type !== 'more') rules.push({ type: 'more', decls: [], pos: d.pos });
      rules[rules.length - 1].decls.push(d);
    }
    return { decls, rules };
  }

  const parsed = contents(true);
  return { rules: inline ? [] : parsed.rules, decls: inline ? parsed.decls : [], issues };
}

// Maps a character offset to a 1-based line number.
export function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') starts.push(i + 1);
  return (pos) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= pos) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}
