import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const pack = join(dirname(fileURLToPath(import.meta.url)), '..')
const scripts = join(pack, 'skills/write-the-pitch/scripts')
const example = JSON.parse(readFileSync(join(pack, 'examples/pitch.json'), 'utf8'))
const skills = readdirSync(join(pack, 'skills'))

function build(change) {
  const dir = mkdtempSync(join(tmpdir(), 'pitch-'))
  cpSync(join(pack, 'examples'), dir, { recursive: true })
  const pitch = structuredClone(example)
  change?.(pitch)
  writeFileSync(join(dir, 'pitch.json'), JSON.stringify(pitch))
  const run = spawnSync('python3', ['-B', join(scripts, 'pitch_page.py'), join(dir, 'pitch.json'), join(dir, 'out')], { encoding: 'utf8' })
  const read = (name) => (existsSync(join(dir, 'out', name)) ? readFileSync(join(dir, 'out', name), 'utf8') : null)
  const files = existsSync(join(dir, 'out')) ? readdirSync(join(dir, 'out')) : []
  const result = { code: run.status, out: run.stdout + run.stderr, client: read('tollgate-bakery-pitch.html'), check: read('tollgate-bakery-check.html'), files }
  rmSync(dir, { recursive: true })
  return result
}
const price = (data) => spawnSync('python3', ['-B', join(scripts, 'price.py'), JSON.stringify(data)], { encoding: 'utf8' })

test('the example builds a client page and a check copy', () => {
  const r = build()
  assert.equal(r.code, 0, r.out)
  assert.match(r.client, /Let&#x27;s talk about Wednesdays/)
  assert.match(r.client, /Made-up businesses/)
})

test('the client never sees sources, open questions or the check banner', () => {
  const { client, check } = build()
  for (const secret of ['price.py', 'Can Sunday orders', 'Your check copy', 'mentioned €2,000', 'Call, 6 January']) {
    assert.ok(!client.includes(secret), `client page shows "${secret}"`)
    assert.ok(check.includes(secret), `check copy hides "${secret}"`)
  }
})

test('the pages load nothing from other websites and run no scripts', () => {
  const { client } = build()
  assert.doesNotMatch(client, /(src|href)="https?:|url\(["']?https?:|@import|<script/i)
})

const refusals = [
  ['a fact with no source', (p) => { p.letter[0].source = '' }, /no source/],
  ['a missing price', (p) => { p.price.amount = null }, /the price is missing/],
  ['a price nobody explained', (p) => { delete p.price.source }, /price\.source is empty/],
  ['a forecast of followers', (p) => { p.lead = '10,000 followers in 90 days.' }, /forecasts a number/],
  ['a promised result', (p) => { p.posts[0].why = 'This will bring customers in.' }, /says a result will happen/],
  ['a guarantee', (p) => { p.price.terms = 'Growth guaranteed.' }, /guarantees something/],
  ['a leftover placeholder', (p) => { p.closing = 'Talk soon, [name]' }, /placeholder/],
  ['a request nobody answered', (p) => { p.asked = [] }, /asked is empty/],
  ['an answer with no reply', (p) => { p.asked[2].where = '' }, /asked 3 has no answer/],
  ['a month without dates', (p) => { p.plan.calendar = [] }, /plan\.calendar is empty/],
  ['posts full of gaps', (p) => { p.posts[0].caption = 'Open {need: hours}, from {need: price}' }, /posts have 2 gaps/],
  ['a story with no word on whose yes it needs', (p) => { p.waiting = { opening: 'She cried', caption: 'x', source: 'Call' } }, /waiting needs/],
  ['no next step', (p) => { p.next_steps = [] }, /next_steps is empty/],
  ['a promise next to a refusal', (p) => { p.asked[2].reply = "We can't promise sales. This will bring customers in." }, /says a result will happen/],
  ['four posts', (p) => { p.posts.push(p.posts[0]) }, /shows three posts/],
]
for (const [name, change, message] of refusals) {
  test(`refuses ${name} and writes no page`, () => {
    const r = build(change)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, message)
    assert.deepEqual(r.files, [])
  })
}

test('the default note that refuses promises is allowed', () => {
  assert.match(build().client, /Nobody can honestly promise/)
})

test('a missing detail stays visible for the client and is listed for the owner', () => {
  const r = build((p) => { p.posts[2].opening = 'Winter service, {need: your price}' })
  assert.equal(r.code, 0, r.out)
  assert.match(r.client, /Winter service, <mark>your price<\/mark>/)
  assert.match(r.out, /get this from the client before posts\[3\] goes out: your price/)
})

test('their own wish and a plain refusal are allowed', () => {
  const r = build((p) => { p.asked[0] = { ask: '10,000 followers by winter, guaranteed', reply: 'Nobody can guarantee 10,000 followers in a winter, so we count bookings.', source: 'Call' } })
  assert.equal(r.code, 0, r.out)
})

test('labels, price period, text replies and accents follow the client', () => {
  const r = build((p) => { p.labels = { week: 'Deine erste Woche' }; p.price.per = 'for the whole season'; p.agency.text_to = '+64 21 000 000'; p.client.name = 'Clínica Cykelværksted' })
  assert.deepEqual(r.files.sort(), ['clinica-cykelvaerksted-check.html', 'clinica-cykelvaerksted-pitch.html'])
  const de = build((p) => { p.labels = { week: 'Deine erste Woche' }; p.price.per = 'for the whole season'; p.agency.text_to = '+64 21 000 000' })
  for (const s of [/Deine erste Woche/, /<\/b> for the whole season/, /href="sms:\+6421000000/]) assert.match(de.client, s)
})

test('what is answered elsewhere on the page is listed for the owner only', () => {
  const r = build()
  assert.match(r.out, /"More pre-orders" is answered in: post 3/)
  assert.ok(!r.client.includes('More pre-orders'))
  assert.match(r.check, /More pre-orders/)
})

test('text from the notes can never become markup', () => {
  const { client } = build((p) => { p.letter[0].text = '<img src=x onerror=alert(1)>' })
  assert.ok(!client.includes('<img src=x'))
  assert.ok(client.includes('&lt;img src=x'))
})

test('unreadable colours are corrected', () => {
  const { client } = build((p) => { p.client.colors = { main: '#fff6d0', accent: '#fff7e0' } })
  const get = (n) => client.match(new RegExp(`--${n}:(#[0-9a-f]{6})`))[1]
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  for (const [a, b] of [['on-main', 'main'], ['on-accent', 'accent'], ['ink', 'paper'], ['soft', 'paper']]) assert.ok(contrast(get(a), get(b)) >= 4.5, `${a} on ${b}`)
})

test('price is cost divided by one minus margin', () => {
  const r = JSON.parse(price({ hourly_cost: 40, margin: 60, hours: { all: 25 } }).stdout)
  assert.equal(r.monthly_cost, 1000)
  assert.equal(r.monthly_price, 2500)
  assert.equal(JSON.parse(price({ hourly_cost: 40, margin: 50, hours: { all: 25 }, quoted: 1000 }).stdout).margin_at_quoted, 0)
})

test('price refuses nonsense', () => {
  for (const bad of [{}, { hourly_cost: 40, margin: 100, hours: { a: 1 } }, { hourly_cost: -1, margin: 50, hours: { a: 1 } }, { hourly_cost: 40, margin: 50, hours: {} }]) assert.equal(price(bad).status, 1)
})

test('the example price matches the calculator', () => {
  const r = JSON.parse(price({ hourly_cost: 38, margin: 50, costs: 60, hours: { planning: 3, filming: 4, editing: 12, comments: 3, changes: 2 } }).stdout)
  assert.equal(r.monthly_price, example.price.amount)
  assert.match(example.price.source, new RegExp(`${r.hours} hours`))
})

test('shared guides are identical in every skill that carries them', () => {
  for (const [file, owners] of [['words.md', skills], ['posts-people-watch.md', ['write-the-pitch', 'write-the-week']]]) {
    const texts = new Set(owners.map((s) => readFileSync(join(pack, 'skills', s, 'references', file), 'utf8')))
    assert.equal(texts.size, 1, `${file} differs between skills`)
  }
})

test('every file a skill mentions exists', () => {
  for (const s of skills) {
    const body = readFileSync(join(pack, 'skills', s, 'SKILL.md'), 'utf8')
    for (const [path] of body.matchAll(/(?:references|scripts)\/[\w-]+\.(?:md|py)/g)) assert.ok(existsSync(join(pack, 'skills', s, path)), `${s}: ${path}`)
  }
})

test('the marketplace lists the pack, with no bin folder that would block the Claude app', () => {
  const market = JSON.parse(readFileSync(join(pack, '../../.claude-plugin/marketplace.json'), 'utf8'))
  assert.equal(market.plugins.find((p) => p.name === 'gencreator-agencies')?.source, './packs/gencreator-agencies')
  assert.ok(!existsSync(join(pack, 'bin')))
})
