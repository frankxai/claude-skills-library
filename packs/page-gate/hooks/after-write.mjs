#!/usr/bin/env node
// PostToolUse hook: gates the HTML page an agent just wrote and hands it the findings.
// Exit 2 shows stderr to the agent; the write has already happened, so nothing is blocked.
// Fails open: a crash, an odd payload or a broken config never gets in the way of the edit.

import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGate } from '../bin/page-gate.mjs';
import { readConfig, CONFIG_NAME } from '../lib/page-config.mjs';

const SHOWN = 12;

export function review(payload) {
  const cwd = payload.cwd || process.cwd();
  const named = payload.tool_input?.file_path;
  if (typeof named !== 'string' || !/\.html?$/i.test(named) || /[\\/]node_modules[\\/]/.test(named)) return null;
  const file = isAbsolute(named) ? named : join(cwd, named);
  if (!existsSync(file)) return null;
  const { off, hook } = readConfig(cwd);
  if (!hook) return null;
  // A half-built page often links a stylesheet that does not exist yet, so coverage waits for the CLI.
  const broken = runGate([file], { off, root: cwd }).findings.filter((f) => f.level === 'error' && f.rule !== 'coverage');
  if (!broken.length) return null;
  const lines = broken.slice(0, SHOWN).map((f) => `- line ${f.line} ${f.rule}: ${f.detail}`);
  if (broken.length > SHOWN) lines.push(`- and ${broken.length - SHOWN} more`);
  const fixes = [...new Map(broken.map((f) => [f.rule, f.fix]))].map(([rule, fix]) => `- ${rule}: ${fix}`);
  return [
    `Page gate: ${broken.length} finding(s) in ${named}`, ...lines, 'How to fix:', ...fixes,
    `If the person asked for one of these on purpose, keep it and tell them. To switch a rule off in this project, list it under "off" in ${CONFIG_NAME}.`,
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const message = review(JSON.parse(input));
    if (message) {
      process.stderr.write(`${message}\n`);
      process.exitCode = 2;
    }
  } catch { /* fail open */ }
}
