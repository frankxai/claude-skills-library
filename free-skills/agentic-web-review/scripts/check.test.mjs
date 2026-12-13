import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './check.mjs';

const read = file => readFileSync(new URL('../assets/' + file, import.meta.url), 'utf8');
const record = JSON.parse(read('workshop.json'));
const aligned = JSON.parse(read('aligned.json'));
const page = read('page.txt');
test('literal excerpts survive layout whitespace', () => {
  assert.equal(check(record, page.replaceAll(' ', '\n '), aligned).result, 'match');
});
test('loss of evidence requires review even when the candidate agrees', () => {
  assert.equal(check(record, page.replace('€3,900', '€4,000'), aligned).checks[2].reason, 'source-missing');
});
for (const [field, value] of Object.entries({
  offer: 'Advisory', scope: 'Up to 40', price: '€3,900', terms: null,
  next: 'Book now', source: 'https://example.org/',
})) {
  test('review a change in ' + field, () => {
    assert.equal(check(record, page, {...aligned, [field]: value}).result, 'review');
  });
}
test('reject ungraded keys, absent fields, bad dates and blank references', () => {
  assert.throws(() => check(record, page, {...aligned, extra: true}));
  const { price, ...partial } = aligned;
  assert.throws(() => check(record, page, partial));
  assert.throws(() => check({...record, captured: '2026-04-31'}, page, aligned));
  assert.throws(() => check({...record, facts:{...record.facts, scope:' '}}, page, aligned));
});
test('distinct CLI exit codes', () => {
  const run = name => spawnSync(process.execPath, ['scripts/check.mjs', 'assets/workshop.json',
    'assets/page.txt', 'assets/' + name], {cwd:fileURLToPath(new URL('../', import.meta.url))}).status;
  assert.deepEqual(['aligned.json','drift.json','page.txt'].map(run), [0,1,2]);
});
test('offline page embeds the same three fixtures', () => {
  const raw = read('workshop.html').split('<script id="data" type="application/json">')[1].split('</script>')[0];
  assert.deepEqual(JSON.parse(raw), {record, drift:JSON.parse(read('drift.json')), aligned});
});
import { render } from './render.mjs';
test('a different offer replaces the workshop in the offline template', () => {
  const source = 'https://example.org/studio';
  const facts = {offer:'Studio',scope:'1 team',price:'By quote',terms:'Approval',next:'Enquire'};
  const other = {revision:1,source,captured:'2026-03-15',facts};
  const html = render(other, Object.values(facts).join(' '),
    {source,...facts,terms:'</script>',price:null},'What can A & B expect?');
  assert.match(html,/A &amp; B/);
  assert.doesNotMatch(html,/3,900|workshops|Human × Agent|13 December/);
  assert.equal(html.split('</script>').length,3);
  assert.throws(() => render(other, 'irrelevant', {source,...facts},'How much?'));
});
test('refuse a different source or a sample with no errors', () => {
  assert.throws(() => render(record,page,{...aligned,source:'https://example.org'},'How much?'));
  assert.throws(() => render(record,page,aligned,'How much?'));
});
