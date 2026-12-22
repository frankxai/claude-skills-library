// Optional .page-gate.json in the folder you work from: { "off": ["rule"], "hook": false }

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CONFIG_NAME = '.page-gate.json';

export function readConfig(dir) {
  let text;
  try { text = readFileSync(join(dir, CONFIG_NAME), 'utf8'); } catch { return { off: [], hook: true }; }
  const config = JSON.parse(text);
  if (config.off !== undefined && !(Array.isArray(config.off) && config.off.every((r) => typeof r === 'string'))) {
    throw new Error('"off" must be a list of rule names');
  }
  return { off: config.off ?? [], hook: config.hook !== false };
}
