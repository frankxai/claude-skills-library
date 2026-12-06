#!/usr/bin/env node
/**
 * Validate a character visual lock before spending generation credits.
 *
 *   node validate-lock.mjs <lock.yaml>
 *
 * Structural check, not a YAML parser: it verifies the shape the lock depends
 * on so a record cannot quietly lose the field that keeps a character
 * recognisable.
 *
 * Exit 0 = pass. Exit 1 = violations. Exit 2 = usage error.
 */

import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node validate-lock.mjs <lock.yaml>');
  process.exit(2);
}

let raw;
try {
  raw = readFileSync(file, 'utf8');
} catch {
  console.error(`cannot read ${file}`);
  process.exit(2);
}

const problems = [];
const note = (m) => problems.push(m);

for (const key of ['id', 'name', 'canon_status', 'fixed', 'variable', 'forbidden', 'reference_images']) {
  if (!new RegExp(`^${key}:`, 'm').test(raw)) note(`missing top-level key: ${key}`);
}
for (const key of ['silhouette', 'palette', 'face', 'wardrobe', 'mark']) {
  if (!new RegExp(`^  ${key}:`, 'm').test(raw)) note(`missing fixed.${key}`);
}

// Palette: 7 minimum, every hex carrying the phrase it came from.
const palette = raw.split(/^  palette:/m)[1]?.split(/^  face:/m)[0] ?? '';
const hexes = palette.match(/#[0-9a-fA-F]{6}/g) ?? [];
const froms = (palette.match(/^\s+from:/gm) ?? []).length;
if (hexes.length < 7) note(`palette needs at least 7 hex values, found ${hexes.length}`);
if (froms < hexes.length) note(`every hex needs a "from:" phrase (hex=${hexes.length}, from=${froms})`);

// Three-digit or five-digit hex is a typo waiting to drift.
for (const m of raw.matchAll(/#([0-9a-fA-F]{3,5})\b/g)) {
  if (m[1].length !== 6) note(`malformed hex "#${m[1]}"`);
}

// A mark that cannot be seen in a portrait is not a tie-breaker.
const markIdx = raw.split(/\r?\n/).findIndex((l) => /^  mark:/.test(l));
let mark = '';
if (markIdx >= 0) {
  const lines = raw.split(/\r?\n/);
  const inline = lines[markIdx].replace(/^  mark:\s*/, '').trim();
  if (inline && !['>-', '|', '>'].includes(inline)) {
    mark = inline;
  } else {
    const buf = [];
    for (let i = markIdx + 1; i < lines.length; i++) {
      if (/^\s{2}\S/.test(lines[i]) && !/^\s{4,}/.test(lines[i])) break;
      if (lines[i].trim()) buf.push(lines[i].trim());
    }
    mark = buf.join(' ');
  }
}
if (mark.length < 30) note(`mark is too short to identify anyone (${mark.length} chars)`);

// The refusal list is the half that actually prevents drift.
const forbid = raw.split(/^forbidden:/m)[1]?.split(/^reference_images:/m)[0] ?? '';
const forbidCount = (forbid.match(/^  - .+/gm) ?? []).length;
if (forbidCount < 3) note(`forbidden list needs at least 3 entries, found ${forbidCount}`);

if (problems.length) {
  console.log(`FAIL  ${file}`);
  for (const p of problems) console.log(`      ${p}`);
  process.exit(1);
}

console.log(`PASS  ${file}`);
console.log(`      ${hexes.length} hex, ${forbidCount} refusals, mark ${mark.length} chars`);
process.exit(0);
