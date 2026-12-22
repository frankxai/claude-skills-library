// A browser to use the reviewed page in, the way a visitor would. Clicking,
// typing and sending are fine here: requests that would send something are
// stopped in the browser and listed in `blocked`.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { checkTarget, lockWrites, startFilterProxy } from './guard.mjs';
import { loadPlaywright, safeToRequest } from './collect.mjs';

const TYPES = {
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

/** Serve one HTML file, plus the styles, scripts, fonts and media in its own folder. Nothing else is readable. */
export async function serveHtml(file) {
  const path = realpathSync(file);
  if (statSync(path).size > 5_000_000) throw new Error('file is larger than 5 MB');
  const body = readFileSync(path);
  const root = dirname(path);
  const asset = (url) => {
    const wanted = resolve(root, `.${decodeURIComponent(new URL(url, 'http://x').pathname)}`);
    if (!TYPES[extname(wanted).toLowerCase()] || !existsSync(wanted)) return null;
    const real = realpathSync(wanted);
    if (!real.startsWith(root + sep) || real.slice(root.length).includes(`${sep}.`)) return null;
    return { type: TYPES[extname(wanted).toLowerCase()], data: readFileSync(real) };
  };
  const server = createServer((req, res) => {
    let found = null;
    if (new URL(req.url, 'http://x').pathname === '/') found = { type: 'text/html; charset=utf-8', data: body };
    else try { found = asset(req.url); } catch { /* answered 404 */ }
    res.writeHead(found ? 200 : 404, { 'content-type': found?.type ?? 'text/plain' });
    res.end(found?.data ?? '');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

/**
 * Open the reviewed site. `out` is the review folder, so the address and who
 * authorised it come from the review itself.
 * Returns { page, blocked, messages, shoot, close }; `page` is a Playwright page.
 */
export async function openSite(out = '.site-review', { width = 390, height = width < 600 ? 844 : 900, path = '' } = {}) {
  const { snapshot } = JSON.parse(readFileSync(join(out, 'state.json'), 'utf8'));
  const html = snapshot.mode === 'html' ? await serveHtml(snapshot.source) : null;
  const start = new URL(path, html?.url ?? snapshot.pages[0].url);
  const home = new URL(html?.url ?? snapshot.pages[0].url);
  let proxy, browser;
  const close = async () => { await browser?.close().catch(() => {}); await proxy?.close(); html?.close(); };
  try {
    if (start.origin !== home.origin) throw new Error('refused: only the reviewed site can be opened');
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(home.hostname);
    if (!html) await checkTarget(start.href, { allowLocal: local, authorized: snapshot.authorized ?? undefined });
    proxy = await startFilterProxy({
      allowLocal: local, upstream: html ? undefined : process.env.HTTPS_PROXY || process.env.https_proxy,
      only: html ? home.host : undefined,
    });
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
    browser = await (await loadPlaywright()).launch({ headless: true, proxy: { server: proxy.url, bypass: '<-loopback>' }, ...(executablePath ? { executablePath } : {}) });
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block', acceptDownloads: false });
    const blocked = [];
    const messages = [];
    await lockWrites(context, {
      refuse: (request) => request.url() !== start.href && (request.isNavigationRequest() || ['fetch', 'xhr'].includes(request.resourceType())) && !safeToRequest(new URL(request.url())),
      note: (request) => blocked.push({ method: request.method(), url: request.url(), data: request.postData()?.slice(0, 500) ?? null }),
    });
    const page = await context.newPage();
    context.on('page', (other) => { if (other !== page) { messages.push(`opened a new tab: ${other.url()}`); other.close().catch(() => {}); } });
    page.on('dialog', (d) => { messages.push(`${d.type()}: ${d.message()}`); d.dismiss().catch(() => {}); });
    page.on('pageerror', (e) => messages.push(`script error: ${e.message.split('\n')[0]}`));
    page.on('response', (r) => { if (r.status() >= 400) messages.push(`answered ${r.status()}: ${r.url()}`); });
    page.setDefaultTimeout(8000);
    await page.goto(start.href, { waitUntil: 'load', timeout: 30_000 });
    await page.waitForTimeout(800);
    let n = 0;
    /** Save what the window shows now next to the pack, for the `shot` field of a finding. */
    const shoot = async (name = `try-${width}-${++n}`) => {
      const file = `${name.replace(/[^\w-]/g, '-')}.jpg`;
      await page.screenshot({ path: join(out, 'reading', file), type: 'jpeg', quality: 70, scale: 'css' });
      return file;
    };
    return { page, blocked, messages, shoot, close };
  } catch (err) {
    await close();
    throw err;
  }
}
