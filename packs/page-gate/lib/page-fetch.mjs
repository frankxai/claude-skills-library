// Reads a live page and every stylesheet it links or imports, so the gate can judge a site
// without a checkout. Plain anonymous GETs, no scripts run. Paths are absolute URLs.
//
// The page decides which stylesheets are asked for, so it must not be able to aim the gate at the
// machine or network it runs on. A private address is read only on the origin the caller named.

import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { pipeline } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { parseHtml, linksStylesheet } from './page-html.mjs';
import { parseCss } from './page-css.mjs';
import { decodeText } from './page-text.mjs';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_SHEETS = 80;
const AT_ONCE = 8;
const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 20_000;
const HEADERS = {
  'user-agent': 'page-gate/0.1 (+https://github.com/frankxai/claude-skills-library/tree/main/packs/page-gate)',
  accept: 'text/html,text/css,*/*;q=0.1',
  'accept-encoding': 'gzip, deflate, br',
};
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const UNPACK = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress };

const PRIVATE = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) {
  PRIVATE.addSubnet(net, bits, 'ipv4');
}
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) PRIVATE.addSubnet(net, bits, 'ipv6');

export const isPrivateAddress = (address) => PRIVATE.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');
export const isWeb = (value) => /^https?:\/\//i.test(value);

const bare = (url) => { const u = new URL(url); u.hash = ''; return u.href; };
const refusal = () => new Error('is on a private address, which the gate reads only on the site you name yourself');

// Checked where the connection takes its address, so a name cannot resolve differently later.
function publicLookup(host, options, done) {
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error) { done(error); return; }
    const open = found.filter(({ address }) => !isPrivateAddress(address));
    if (!open.length) done(refusal());
    else if (options.all) done(null, open);
    else done(null, open[0].address, open[0].family);
  });
}

function request(url, trusted, signal) {
  const { protocol, hostname, origin } = new URL(url);
  const guarded = origin !== trusted;
  const host = hostname.replace(/^\[|\]$/g, '');
  if (guarded && isIP(host) && isPrivateAddress(host)) throw refusal();
  return new Promise((done, fail) => {
    const options = { signal, headers: HEADERS, ...(guarded ? { lookup: publicLookup } : {}) };
    (protocol === 'https:' ? https : http).get(url, options, done).on('error', fail);
  });
}

async function readBody(response) {
  const packing = (response.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
  if (packing !== 'identity' && !UNPACK[packing]) throw new Error(`is packed as ${packing}, which the gate cannot read`);
  const stream = packing === 'identity' ? response : pipeline(response, UNPACK[packing](), () => {});
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`is larger than ${MAX_BYTES / 1024 / 1024} MB`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function get(start, { trusted, kind, fallback }) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    let url = bare(start);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await request(url, trusted, signal);
      const { location } = response.headers;
      if (REDIRECTS.has(response.statusCode) && location) {
        response.destroy();
        url = bare(new URL(location, url).href);
        if (!isWeb(url)) throw new Error('redirects to something that is not a web address');
        continue;
      }
      if (response.statusCode < 200 || response.statusCode > 299) {
        response.destroy();
        throw new Error(`answered HTTP ${response.statusCode}`);
      }
      const header = response.headers['content-type'] ?? '';
      const charset = /charset\s*=\s*"?([^\s;"]+)/i.exec(header)?.[1];
      return { url, type: header.split(';')[0].trim().toLowerCase(), ...decodeText(await readBody(response), { kind, charset, fallback }) };
    }
    throw new Error(`redirects more than ${MAX_REDIRECTS} times`);
  } catch (error) {
    throw signal.aborted ? new Error(`gave no answer in ${TIMEOUT_MS / 1000} seconds`) : error;
  }
}

// Returns { page, files: Map(url -> text), failed: Map(url -> why), finalOf: Map(url -> url) }.
// A stylesheet that cannot be read lands in `failed`; the gate turns that into a coverage error.
export async function fetchPage(url, { importsOf, isFont }) {
  const files = new Map();
  const failed = new Map();
  const finalOf = new Map();
  const trusted = new URL(url).origin;
  const top = await get(url, { trusted, kind: 'html' });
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
  const readSheet = async (next) => {
    try {
      const sheet = await get(next, { trusted, kind: 'css', fallback: top.encoding });
      if (sheet.type && sheet.type !== 'text/css') {
        failed.set(next, `was served as ${sheet.type}, which a browser ignores`);
        return;
      }
      finalOf.set(next, sheet.url);
      files.set(sheet.url, sheet.text);
      wantImports(sheet.text, sheet.url);
    } catch (error) {
      failed.set(next, `could not be fetched: ${error.message}`);
    }
  };
  for (let read = 0; queue.length && read < MAX_SHEETS;) {
    const batch = queue.splice(0, Math.min(AT_ONCE, MAX_SHEETS - read));
    read += batch.length;
    await Promise.all(batch.map(readSheet));
  }
  for (const next of queue) failed.set(next, `was not read: the page links more than ${MAX_SHEETS} stylesheets`);
  return { page: top.url, files, failed, finalOf };
}
