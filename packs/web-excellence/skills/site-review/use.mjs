// A browser to use the reviewed page in, the way a visitor would (see session.mjs).
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { checkTarget } from './guard.mjs';
import { launch } from './browser.mjs';
import { openPage } from './session.mjs';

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
  let session;
  const close = async () => { await session?.close(); html?.close(); };
  try {
    if (start.origin !== home.origin) throw new Error('refused: only the reviewed site can be opened');
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(home.hostname);
    if (!html) await checkTarget(start.href, { allowLocal: local, authorized: snapshot.authorized ?? undefined });
    session = await openPage({ launch, url: start.href, width, height, allowLocal: local, only: html ? home.host : undefined });
    const { page, blocked, messages } = session;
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
