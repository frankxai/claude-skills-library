// One browser window on one site, for using the page like a visitor. Clicking,
// typing and sending are fine: requests that would send something are stopped
// in the browser and listed in `blocked`.
import { lockWrites, startFilterProxy } from './guard.mjs';
import { safeToRequest } from './collect.mjs';

/** Returns { page, blocked, messages, close }; `page` is a Playwright page. */
export async function openPage({ launch, url, width = 390, height = width < 600 ? 844 : 900, allowLocal = false, only, memory, limitMs = 30_000 }) {
  let proxy, browser;
  const close = async () => { await browser?.close().catch(() => {}); await proxy?.close(); };
  try {
    proxy = await startFilterProxy({ allowLocal, upstream: only ? undefined : process.env.HTTPS_PROXY || process.env.https_proxy, only });
    browser = await launch({ proxy: { server: proxy.url, bypass: '<-loopback>' } });
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block', acceptDownloads: false, ...(memory ? { storageState: memory } : {}) });
    const blocked = [];
    const messages = [];
    await lockWrites(context, {
      refuse: (request) => request.url() !== url && (request.isNavigationRequest() || ['fetch', 'xhr'].includes(request.resourceType())) && !safeToRequest(new URL(request.url())),
      note: (request) => blocked.push({ method: request.method(), url: request.url(), data: request.postData()?.slice(0, 500) ?? null }),
    });
    const page = await context.newPage();
    context.on('page', (other) => { if (other !== page) { messages.push(`opened a new tab: ${other.url()}`); other.close().catch(() => {}); } });
    page.on('dialog', (d) => { messages.push(`${d.type()}: ${d.message()}`); d.dismiss().catch(() => {}); });
    page.on('pageerror', (e) => messages.push(`script error: ${e.message.split('\n')[0]}`));
    page.on('response', (r) => { if (r.status() >= 400) messages.push(`answered ${r.status()}: ${r.url()}`); });
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(limitMs);
    // Sound is often played by an element that is never put in the page.
    await page.addInitScript(() => {
      window.__played = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...a) { if (!window.__played.includes(this)) window.__played.push(this); return play.apply(this, a); };
    });
    const response = await page.goto(url, { waitUntil: 'load', timeout: limitMs });
    if (response?.status() >= 400) throw new Error(`the site answered ${response.status()}`);
    // Buttons of script-built pages work only once their code has arrived.
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(800);
    return { page, blocked, messages, close };
  } catch (err) {
    await close();
    throw err;
  }
}
