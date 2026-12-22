#!/usr/bin/env node
// Check that every quoted source line in catalog.mjs is in the package it names.
//   node verify-sources.mjs <node_modules>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKS } from '../catalog.mjs';

const root = process.argv[2] ?? 'node_modules';
let bad = 0;
for (const [id, { source }] of Object.entries(CHECKS)) {
  if (source.own) continue;
  const at = source.package.lastIndexOf('@');
  const name = source.package.slice(0, at);
  try {
    const version = JSON.parse(readFileSync(join(root, name, 'package.json'), 'utf8')).version;
    const found = readFileSync(join(root, name, source.file), 'utf8').includes(source.quote);
    if (found) console.log(`ok    ${id}: ${name}@${version} ${source.file}${version === source.package.slice(at + 1) ? '' : ` (cited ${source.package})`}`);
    else { bad++; console.log(`FAIL  ${id}: quote not in ${name}@${version} ${source.file}`); }
  } catch (err) {
    bad++;
    console.log(`FAIL  ${id}: ${err.message}`);
  }
}
process.exit(bad ? 1 : 0);
