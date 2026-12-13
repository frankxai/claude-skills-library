import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const fields = ['offer', 'scope', 'price', 'terms', 'next'];
const compact = value => value.replace(/\s+/gu, ' ').trim();

function shape(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      !keys.every(key => Object.hasOwn(value, key))) {
    throw new Error(label + ' must contain exactly ' + keys.join(', '));
  }
}

function strings(value, keys, label) {
  shape(value, keys, label);
  for (const key of keys) {
    if (typeof value[key] !== 'string' || !compact(value[key])) {
      throw new Error(label + '.' + key + ' needs text');
    }
  }
}

function digest(text) {
  return createHash('sha256').update(text).digest('hex');
}

// A reviewer selects excerpts from ONE offer. Text outside those excerpts is ungraded.
export function check(record, page, candidate) {
  shape(record, ['revision', 'source', 'captured', 'facts'], 'record');
  if (record.revision !== 1) throw new Error('Unsupported record revision');
  const url = new URL(record.source);
  if (url.protocol !== 'https:' || url.username || url.password ||
      typeof record.source !== 'string') throw new Error('Expected public HTTPS source');
  if (typeof record.captured !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(record.captured) ||
      new Date(record.captured).toISOString().slice(0, 10) !== record.captured) {
    throw new Error('Expected calendar date YYYY-MM-DD');
  }
  strings(record.facts, fields, 'facts');
  shape(candidate, ['source', ...fields], 'candidate');
  if (typeof page !== 'string' || !compact(page)) throw new Error('Empty page excerpt');
  const evidence = compact(page);
  const checks = fields.map(field => {
    const expected = compact(record.facts[field]);
    const actual = candidate[field];
    const reason = !evidence.includes(expected) ? 'source-missing'
      : actual === null ? 'unanswered'
      : typeof actual !== 'string' || compact(actual) !== expected ? 'different'
      : 'match';
    return { field, reason };
  });
  const sameSource = candidate.source === record.source;
  return {
    revision: 1, source: record.source, captured: record.captured,
    recordHash: digest(JSON.stringify(record)), excerptHash: digest(page),
    candidateHash: digest(JSON.stringify(candidate)), sameSource, checks,
    result: sameSource && checks.every(x => x.reason === 'match') ? 'match' : 'review',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [reference, page, candidate] = process.argv.slice(2);
    if (process.argv.length !== 5) throw new Error('Usage: node check.mjs record.json page.txt candidate.json');
    const read = path => readFileSync(path, 'utf8');
    const result = check(JSON.parse(read(reference)), read(page), JSON.parse(read(candidate)));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.result === 'match' ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
