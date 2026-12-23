// SKILL.md frontmatter parsing. A JavaScript port of scripts/_skillmeta.py so the
// kit runs with Node alone. It handles the YAML subset real skills use: plain
// `key: value` pairs and block scalars (`key: |` / `key: >`). It also records
// plain scalars that a strict YAML parser would reject, because Claude Code reads
// frontmatter with a real YAML parser and a skill whose frontmatter fails to
// parse never loads.

const FM_RE = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/;
const KEY_RE = /^([A-Za-z0-9_-]+):(?:\s+(.*)|\s*)$/;
const BLOCK = new Set(['|', '>', '|-', '>-', '|+', '>+']);
// A plain (unquoted) scalar cannot start with these YAML indicators.
const BAD_START = /^[\[\]{}&*!%@`|>#]/;

/** The value of a quoted scalar, ignoring a trailing comment; null if not quoted. */
function quotedScalar(v) {
  const q = v[0];
  if (q !== '"' && q !== "'") return null;
  let out = '';
  for (let i = 1; i < v.length; i += 1) {
    const c = v[i];
    if (q === "'" && c === "'" && v[i + 1] === "'") { out += "'"; i += 1; continue; }
    if (q === '"' && c === '\\' && i + 1 < v.length) { out += v[i + 1]; i += 1; continue; }
    if (c === q) {
      const rest = v.slice(i + 1).trim();
      return rest === '' || rest.startsWith('#') ? out : null;
    }
    out += c;
  }
  return null;
}

export function splitFrontmatter(text) {
  const m = FM_RE.exec(text);
  if (!m) return null;
  return { raw: m[1], bodyStart: m.index + m[0].length, headerLines: m[0].split('\n').length - 1 };
}

/**
 * @returns {{ data: Record<string,string>, yamlRisks: {key:string, reason:string}[], body: string, bodyLineOffset: number } | null}
 */
export function parseFrontmatter(text) {
  const split = splitFrontmatter(text);
  if (!split) return null;
  const lines = split.raw.split(/\r?\n/);
  const data = {};
  const yamlRisks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\t/.test(line)) yamlRisks.push({ key: '(indent)', reason: 'tab used for indentation; YAML forbids tabs' });
    const km = KEY_RE.exec(line);
    if (!km) { i += 1; continue; }
    const key = km[1];
    const val = (km[2] ?? '').trim();
    if (BLOCK.has(val)) {
      const block = [];
      i += 1;
      while (i < lines.length) {
        const nxt = lines[i];
        if (nxt.trim() === '') { block.push(''); i += 1; continue; }
        if (nxt.length - nxt.trimStart().length === 0) break;
        block.push(nxt.trim());
        i += 1;
      }
      data[key] = block.join(val.startsWith('|') ? '\n' : ' ').trim();
      continue;
    }
    // Indented continuation lines of a multi-line plain scalar.
    let full = val;
    i += 1;
    while (i < lines.length && /^\s+\S/.test(lines[i]) && !KEY_RE.test(lines[i].trim()) && !/^\s+-\s/.test(lines[i])) {
      full += ' ' + lines[i].trim();
      i += 1;
    }
    const q = quotedScalar(full);
    if (q !== null) { data[key] = q; continue; }
    if (full) {
      if (/:\s/.test(full)) yamlRisks.push({ key, reason: 'unquoted value contains ": ", which strict YAML parsers reject' });
      else if (BAD_START.test(full)) yamlRisks.push({ key, reason: `unquoted value starts with "${full[0]}", a YAML indicator` });
      else if (/\s#/.test(full)) yamlRisks.push({ key, reason: 'unquoted value contains " #"; YAML drops everything after it as a comment' });
    }
    // YAML ends a plain scalar at " #": the rest is a comment, not part of the value.
    const hash = full.search(/\s#/);
    data[key] = (hash === -1 ? full : full.slice(0, hash)).trim();
  }
  return {
    data,
    yamlRisks,
    body: text.slice(split.bodyStart),
    bodyLineOffset: split.headerLines,
  };
}
