// Reads a live page and every stylesheet it links or imports, so the gate can judge a site
// without a checkout. Plain anonymous GETs, no scripts run. Paths are absolute URLs.

import { parseHtml, linksStylesheet } from './page-html.mjs';
import { parseCss } from './page-css.mjs';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_SHEETS = 80;
const TIMEOUT_MS = 20_000;
const AGENT = 'page-gate/0.1 (+https://github.com/frankxai/claude-skills-library/tree/main/packs/page-gate)';

export const isWeb = (value) => /^https?:\/\//i.test(value);

const bare = (url) => { const u = new URL(url); u.hash = ''; return u.href; };

async function get(url, fetchImpl) {
  const response = await fetchImpl(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': AGENT, accept: 'text/html,text/css,*/*;q=0.1' },
  });
  if (!response.ok) throw new Error(`answered HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`is larger than ${MAX_BYTES / 1024 / 1024} MB`);
    chunks.push(chunk);
  }
  return {
    url: bare(response.url || url),
    type: (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(),
    text: Buffer.concat(chunks).toString('utf8'),
  };
}

// Returns { page, files: Map(url -> text), failed: Map(url -> why), finalOf: Map(url -> url) }.
// A stylesheet that cannot be read lands in `failed`; the gate turns that into a coverage error.
export async function fetchPage(url, { fetchImpl = fetch, importsOf, isFont }) {
  const files = new Map();
  const failed = new Map();
  const finalOf = new Map();
  const top = await get(url, fetchImpl);
  if (top.type && !['text/html', 'application/xhtml+xml'].includes(top.type)) throw new Error(`is ${top.type}, not a page`);
  files.set(top.url, top.text);
  finalOf.set(bare(url), top.url);

  const queue = [];
  const want = (href, base) => {
    let target;
    try { target = new URL(href.trim(), base); } catch { return; }
    if (!/^https?:$/.test(target.protocol) || isFont(target.hostname)) return;
    target.hash = '';
    if (finalOf.has(target.href)) return;
    finalOf.set(target.href, target.href);
    queue.push(target.href);
  };
  const wantImports = (css, base) => { for (const href of importsOf(parseCss(css))) want(href, base); };

  for (const el of parseHtml(top.text).elements) {
    if (el.inert) continue;
    if (linksStylesheet(el)) want(el.attrs.href, top.url);
    if (el.tag === 'style' && el.children[0]) wantImports(el.children[0].text, top.url);
  }
  for (let read = 0; queue.length; read += 1) {
    const next = queue.shift();
    if (read >= MAX_SHEETS) {
      failed.set(next, `was not read: the page links more than ${MAX_SHEETS} stylesheets`);
      continue;
    }
    try {
      const sheet = await get(next, fetchImpl);
      if (sheet.type && sheet.type !== 'text/css') {
        failed.set(next, `was served as ${sheet.type}, which a browser ignores`);
        continue;
      }
      finalOf.set(next, sheet.url);
      files.set(sheet.url, sheet.text);
      wantImports(sheet.text, sheet.url);
    } catch (error) {
      failed.set(next, `could not be fetched: ${error.name === 'TimeoutError' ? 'no answer in 20 seconds' : error.message}`);
    }
  }
  return { page: top.url, files, failed, finalOf };
}
