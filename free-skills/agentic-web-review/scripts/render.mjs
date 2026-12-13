import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check } from './check.mjs';

const template = readFileSync(new URL('../assets/workshop.html', import.meta.url), 'utf8');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function render(record, page, drift, title) {
  const {source, captured, facts} = record;
  const aligned = {source, ...facts};
  if (check(record, page, aligned).result !== 'match') throw new Error('Missing source excerpts');
  const review = check(record, page, drift);
  if (!review.sameSource || review.result !== 'review') throw new Error('Use a differing example from this source');
  if (Object.values(drift).some(x => x !== null && typeof x !== 'string')) throw new Error('Use text or null');
  if (!title?.trim()) throw new Error('Supply a buyer question');
  const data = JSON.stringify({record,drift,aligned}, null, 2).replaceAll('<', '\\u003c');
  const replacements = [
    [/<title>.*?<\/title>/, '<title>' + escape(title) + ' · Starlight Intelligence</title>'],
    [/<h1>.*?<\/h1>/, '<h1>' + escape(title) + '</h1>'],
    [/<p>.*?<\/p>/, '<p>' + escape(facts.price + ' ' + facts.terms) + '</p>'],
    [/<div class="source">.*?<\/div>/, '<div class="source"><a href="' + escape(source) +
      '">Read the original page ↗</a><span>Source captured ' + captured + '</span></div>'],
    [/<script id="data"[^>]*>[\s\S]*?<\/script>/, '<script id="data" type="application/json">' + data + '</script>'],
  ];
  return replacements.reduce((html, [pattern, value]) => {
    if (!pattern.test(html)) throw new Error('Template changed');
    return html.replace(pattern, () => value);
  }, template);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [reference, page, sample, title] = process.argv.slice(2);
    if (process.argv.length !== 6) throw new Error('Usage: node render.mjs record.json page.txt sample.json "Question"');
    const read = path => readFileSync(path, 'utf8');
    console.log(render(JSON.parse(read(reference)), read(page), JSON.parse(read(sample)), title));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
