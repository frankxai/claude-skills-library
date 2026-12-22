// Browser work: visit pages and gather a plain JSON snapshot. No judgement here.
import { lockWrites, startFilterProxy } from './guard.mjs';
import { contentProbe, scrollProbe, deadCandidates, withoutHandlers } from './layout.mjs';

export const WIDTHS = [390, 768, 1440];
const HEIGHTS = { 390: 844, 768: 1024, 1440: 900 };
export const SHOT_MAX_HEIGHT = 8000;
const UNSAFE_PATH = /log[-_]?out|sign[-_]?out|unsubscribe|delete|remove|add[-_]to[-_]cart|checkout|\/cart\b|confirm|accept|cancel/i;
/** False for addresses whose name suggests that opening them changes something. */
export const safeToRequest = (u) => !UNSAFE_PATH.test(u.pathname + u.search);
const FILE_PATH = /\.(pdf|zip|png|jpe?g|gif|webp|svg|mp[34]|webm|dmg|exe|xml|json|txt|ics)$/i;
const WANTED = [/pric|plans/i, /contact/i, /about|team/i, /product|service|work|case|customer|portfolio/i, /start|demo|book/i];

/** Browser errors in words a site owner can act on. */
export function plain(err) {
  const text = String(err?.message ?? err).split('\n')[0];
  if (/execution context was destroyed|frame was detached|interrupted by another navigation|navigating to/i.test(text)) return 'the page keeps reloading or sending you elsewhere by itself, so it could not be measured';
  if (/target (page, context or browser )?.*closed|browser has been closed|timeout .*exceeded|Timeout \d+ms/i.test(text)) return 'the page did not finish in time (it may be very large or never stop loading); try a larger --budget';
  if (/ERR_TOO_MANY_REDIRECTS/.test(text)) return 'the address redirects in a circle';
  if (/ERR_CERT|SSL/.test(text)) return 'the security certificate was not accepted';
  if (/ERR_(NAME_NOT_RESOLVED|CONNECTION|TUNNEL|EMPTY_RESPONSE|PROXY)/.test(text)) return 'the site could not be reached';
  return text.replace(/^[\w.]+: /, '');
}

/** Runs in the page before any of its own scripts. */
function observePerformance() {
  const seen = (window.__review = { lcp: 0, lcpEl: null, shifts: [], tasks: [] });
  const watch = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch { /* unsupported */ } };
  watch('largest-contentful-paint', (e) => { seen.lcp = e.startTime; seen.lcpEl = e.element; });
  watch('layout-shift', (e) => { if (!e.hadRecentInput) seen.shifts.push({ t: e.startTime, v: e.value, el: e.sources?.[0]?.node }); });
  watch('longtask', (e) => seen.tasks.push(e.duration));
}

/** Helpers shared by the in-page probes. Installed as window.__rv. */
function installHelpers() {
  // Four levels, or more until the selector names this element only.
  const selector = (el) => {
    if (!el || el.nodeType !== 1) return 'body';
    const parts = [];
    const unique = () => document.querySelectorAll(parts.join(' > ')).length === 1;
    for (let n = el; n && n !== document.documentElement && (parts.length < 4 || !unique()); n = n.parentElement) {
      if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
      const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [];
      parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const visible = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || r.right + scrollX <= 0 || r.bottom + scrollY <= 0) return false;
    const s = getComputedStyle(el);
    return !(s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)');
  };
  /** Text a sighted visitor sees: leaves out screen-reader-only text, which innerText includes. */
  const seenText = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = '';
    while (walker.nextNode()) {
      let shown = true;
      for (let n = walker.currentNode.parentElement; n && n !== el && shown; n = n.parentElement) {
        shown = getComputedStyle(n).display === 'contents' || visible(n);
      }
      if (shown) text += walker.currentNode.textContent;
    }
    return text.replace(/\s+/g, ' ').trim();
  };
  const name = (el) => {
    const by = el.getAttribute('aria-labelledby');
    const text = el.getAttribute('aria-label')
      || (by && by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' '))
      || el.innerText || el.value || el.querySelector('img[alt]')?.alt || el.querySelector('svg title')?.textContent || el.title || '';
    return text.replace(/\s+/g, ' ').trim().slice(0, 120);
  };
  window.__rv = { selector, rect, visible, seenText, name };
}

/** Everything read from the DOM at one width. */
function probe(width) {
  const { selector, rect, visible, seenText, name } = window.__rv;
  const root = document.documentElement;
  const all = [...document.body.querySelectorAll('*')].slice(0, 6000);
  const scrollWidth = Math.max(root.scrollWidth, document.body.scrollWidth);
  const clipsX = (s) => ['hidden', 'auto', 'scroll', 'clip'].includes(s.overflowX);
  // html/body with overflow-x hidden means the reader cannot scroll sideways.
  const pageClips = [root, document.body].some((n) => ['hidden', 'clip'].includes(getComputedStyle(n).overflowX));

  const overflowers = [];
  if (!pageClips && scrollWidth > width + 1) {
    const wide = new Set();
    for (const el of all) {
      if (!visible(el) || el.getBoundingClientRect().right + scrollX <= width + 1) continue;
      let held = false;
      for (let p = el.parentElement; p && p !== document.body && p !== root; p = p.parentElement) {
        if (clipsX(getComputedStyle(p)) || wide.has(p)) { held = true; break; }
      }
      if (!held) wide.add(el);
    }
    for (const el of [...wide].slice(0, 5)) overflowers.push({ selector: selector(el), rect: rect(el) });
  }

  const textNodes = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
  const lineRects = (node) => { const r = document.createRange(); r.selectNodeContents(node); return [...r.getClientRects()].filter((b) => b.width > 1); };

  const clipped = [];
  const flagged = new Set();
  for (const el of all) {
    if (!textNodes(el).length || !visible(el)) continue;
    const lines = textNodes(el).flatMap(lineRects);
    let box = el;
    for (let depth = 0; box && box !== document.body && depth < 3; box = box.parentElement, depth++) {
      const s = getComputedStyle(box);
      if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) break;
      const b = box.getBoundingClientRect();
      if (b.height <= 8 || b.width <= 8) continue;
      const cutsY = ['hidden', 'clip'].includes(s.overflowY) && b.height < 600
        && lines.some((l) => l.top >= b.top - 2 && l.bottom <= b.bottom + 2) && lines.some((l) => l.bottom > b.bottom + 4);
      const cutsX = box === el && ['hidden', 'clip'].includes(s.overflowX) && box.scrollWidth > box.clientWidth + 2
        && lines.some((l) => l.right > b.right + 2 && l.left < b.right);
      if ((cutsY || cutsX) && !flagged.has(box)) {
        flagged.add(box);
        clipped.push({ selector: selector(box), text: box.innerText.slice(0, 120), rect: rect(box) });
        break;
      }
    }
  }
  // A table wider than a box that hides the rest and cannot be scrolled: whole columns are gone.
  for (const table of document.querySelectorAll('table')) {
    if (!visible(table)) continue;
    let box = table.parentElement;
    while (box && box !== document.body && getComputedStyle(box).overflowX === 'visible') box = box.parentElement;
    if (!box || box === document.body || !['hidden', 'clip'].includes(getComputedStyle(box).overflowX) || flagged.has(box)) continue;
    const edge = box.getBoundingClientRect().right;
    const lost = [...(table.rows[0]?.cells ?? [])].filter((c) => c.getBoundingClientRect().right > edge + 8).map((c) => c.innerText.trim()).filter(Boolean);
    if (lost.length) { flagged.add(box); clipped.push({ selector: selector(box), text: `table columns cut off: ${lost.join(', ')}`, rect: rect(box) }); }
  }

  const textBlocks = [];
  for (const el of document.querySelectorAll('p, li, dd, td, blockquote, div')) {
    if (el.closest('pre, code, nav')) continue;
    if (el.tagName === 'DIV' && !textNodes(el).length) continue;
    if (el.querySelector('p, li, dd, blockquote, div') || !visible(el)) continue;
    const chars = seenText(el).length;
    if (chars < 40) continue;
    const range = document.createRange(); range.selectNodeContents(el);
    const tops = [];
    for (const b of range.getClientRects()) if (b.width > 1 && !tops.some((t) => Math.abs(t - b.top) < b.height * 0.6)) tops.push(b.top);
    textBlocks.push({ selector: selector(el), chars, lines: tops.length || 1, fontSize: parseFloat(getComputedStyle(el).fontSize), rect: rect(el) });
  }

  // WCAG 2.5.8 with its inline and spacing exceptions, approximated.
  const controls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]')].slice(0, 1500).filter(visible);
  const boxes = controls.map((el) => {
    let r = el.getBoundingClientRect();
    const label = /checkbox|radio/.test(el.type) && el.labels?.[0];
    if (label) { const l = label.getBoundingClientRect(); r = { left: Math.min(r.left, l.left), top: Math.min(r.top, l.top), right: Math.max(r.right, l.right), bottom: Math.max(r.bottom, l.bottom) }; }
    // A link that wraps a taller child (an image, a block) is as big as that child.
    for (const child of el.children) {
      const c = child.getBoundingClientRect();
      if (c.width > 1 && c.height > 1) r = { left: Math.min(r.left, c.left), top: Math.min(r.top, c.top), right: Math.max(r.right, c.right), bottom: Math.max(r.bottom, c.bottom) };
    }
    return { el, left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.right - r.left, h: r.bottom - r.top };
  });
  const under = (b) => b.w < 23.5 || b.h < 23.5;
  const inline = (el) => {
    if (getComputedStyle(el).display !== 'inline') return false;
    const block = el.parentElement;
    const rest = [...block.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/[\s|·•,/\-–—]+/g, '');
    return rest.length > 1;
  };
  const smallTargets = boxes.filter((b) => under(b) && !inline(b.el)).filter((b) => {
    const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
    return boxes.some((o) => {
      if (o === b || o.el.contains(b.el) || b.el.contains(o.el)) return false;
      if (under(o)) return Math.hypot((o.left + o.right) / 2 - cx, (o.top + o.bottom) / 2 - cy) < 24;
      return Math.hypot(Math.max(o.left - cx, 0, cx - o.right), Math.max(o.top - cy, 0, cy - o.bottom)) < 12;
    });
  }).slice(0, 40).map((b) => ({ selector: selector(b.el), w: Math.round(b.w), h: Math.round(b.h), name: name(b.el), rect: rect(b.el) }));

  const images = [...document.images].filter(visible).map((el) => ({
    selector: selector(el), src: el.currentSrc || el.src, alt: el.getAttribute('alt'),
    decorative: !!el.closest('[aria-hidden="true"]') || ['presentation', 'none'].includes(el.getAttribute('role')) || el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby'),
    naturalW: el.naturalWidth, naturalH: el.naturalHeight, w: el.width, h: el.height,
    vector: /\.svg(\?|$)|^data:image\/svg/i.test(el.currentSrc || el.src), rect: rect(el),
  }));

  const forms = [...document.forms];
  const fields = [...document.querySelectorAll('input, select, textarea')]
    .filter((el) => !['hidden', 'submit', 'button', 'reset', 'image'].includes(el.type) && visible(el))
    .map((el) => {
      const by = el.getAttribute('aria-labelledby');
      const labelled = [...(el.labels ?? [])].some((l) => l.textContent.trim() || l.querySelector('img[alt]:not([alt=""])'))
        || !!el.getAttribute('aria-label')?.trim() || !!el.title.trim()
        || !!(by && by.split(/\s+/).some((id) => document.getElementById(id)?.textContent.trim()));
      return {
        selector: selector(el), type: el.type, labelled, placeholder: el.getAttribute('placeholder'), form: forms.indexOf(el.form),
        textEntry: !['checkbox', 'radio', 'range', 'color', 'file'].includes(el.type),
        fontSize: parseFloat(getComputedStyle(el).fontSize), rect: rect(el),
      };
    });

  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
    .filter((el) => el.checkVisibility({ checkVisibilityCSS: true }))
    .map((el) => ({ level: Number(el.tagName[1]), text: (el.innerText || el.textContent || el.querySelector('img[alt]')?.alt || '').replace(/\s+/g, ' ').trim().slice(0, 160), selector: selector(el), rect: rect(el) }));

  const links = [...document.querySelectorAll('a[href]')].slice(0, 600).map((el) => ({
    selector: selector(el), name: name(el), href: el.href, visible: visible(el), rect: rect(el),
  }));

  const background = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none') return `image:${s.backgroundImage}`;
      if (!/rgba\(.*,\s*0(\.\d+)?\)$|transparent/.test(s.backgroundColor)) return s.backgroundColor;
    }
    return 'rgb(255, 255, 255)';
  };
  const ctas = [];
  for (const el of controls) {
    if (!el.matches('a[href], button, input[type=submit], input[type=button], [role=button]') || el.matches('[aria-pressed], [aria-selected], [role=tab]')) continue;
    const r = el.getBoundingClientRect();
    const label = name(el);
    if (r.top + scrollY >= innerHeight || r.height < 28 || r.height > 90 || r.width < 56 || label.length < 2 || label.length > 48) continue;
    if (el.hasAttribute('aria-expanded') || el.hasAttribute('aria-haspopup') || el.closest('[class*=cookie i], [id*=cookie i], [class*=consent i], [id*=consent i]')) continue;
    const s = getComputedStyle(el);
    const own = s.backgroundImage !== 'none' || !/rgba\(.*,\s*0(\.[0-5]\d*)?\)$|transparent/.test(s.backgroundColor);
    const filled = own && background(el) !== background(el.parentElement);
    const outlined = parseFloat(s.borderTopWidth) >= 1 && s.borderTopStyle !== 'none' && parseFloat(s.borderBottomWidth) >= 1;
    if (filled || outlined) ctas.push({ selector: selector(el), name: label, target: el.href || '', style: filled ? 'filled' : 'outlined', fill: filled ? background(el) : null, rect: rect(el) });
  }

  return {
    title: document.title, lang: root.lang, scrollWidth, scrollHeight: root.scrollHeight,
    text: document.body.innerText.slice(0, 20000),
    overflowers, clipped, textBlocks, smallTargets, images, fields, headings, links, ctas,
  };
}

function motionProbe() {
  const { selector, rect, visible } = window.__rv;
  const moves = /^(transform|translate|rotate|scale|left|top|right|bottom|offsetDistance|margin\w*|width|height)$/;
  return document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target).map((a) => {
    const t = a.effect.getComputedTiming();
    return { a, el: a.effect.target, infinite: t.iterations === Infinity, ms: t.activeDuration };
  }).filter((m) => (m.infinite || m.ms >= 5000) && visible(m.el) && m.a.effect.getKeyframes().some((k) => Object.keys(k).some((p) => moves.test(p))))
    .slice(0, 10)
    .map((m) => ({ selector: selector(m.el), name: m.a.animationName ?? '', infinite: m.infinite, ms: m.infinite ? null : m.ms, rect: rect(m.el) }));
}

/** Press Tab and compare pixels around the control with and without focus. */
async function focusProbe(page, deadline, stops = 25) {
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;scroll-behavior:auto!important}' }).catch(() => {});
  await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
  const out = [];
  for (let i = 0; i < stops && Date.now() < deadline; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const at = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el.tagName === 'IFRAME') return null;
      const b = el.getBoundingClientRect();
      const { selector, rect, name } = window.__rv;
      const stopsSeen = (window.__rvStops ??= new WeakSet());
      if (stopsSeen.has(el)) return { again: true };
      stopsSeen.add(el);
      // Focus styles are often drawn on a wrapper (:focus-within, or a stretched
      // ::after over a card), so compare the area of the nearby ancestors too.
      let { left, top, right, bottom } = b;
      for (let n = el.parentElement, depth = 0; n && n !== document.body && depth < 4; n = n.parentElement, depth++) {
        const a = n.getBoundingClientRect();
        if (a.width * a.height > innerWidth * innerHeight * 0.5) break;
        left = Math.min(left, a.left); top = Math.min(top, a.top); right = Math.max(right, a.right); bottom = Math.max(bottom, a.bottom);
      }
      // A control under a sticky header cannot be judged from pixels.
      const at = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(b.height / 2, 12));
      // Nor can one under a splash screen or an open dialog.
      let layer = at;
      while (layer && !['fixed', 'absolute'].includes(getComputedStyle(layer).position)) layer = layer.parentElement;
      const over = layer?.getBoundingClientRect();
      const sheet = !!over && !layer.contains(el) && !el.contains(layer) && over.width * over.height > innerWidth * innerHeight * 0.5;
      const covered = !!at && !el.contains(at) && !at.contains(el) && (sheet || !el.parentElement?.contains(at));
      return { selector: selector(el), name: name(el), rect: rect(el), covered, view: { left, top, right, bottom }, vw: innerWidth, vh: innerHeight };
    });
    if (!at) continue;
    if (at.again) break;
    if (at.covered) continue;
    const x = Math.max(at.view.left - 8, 0), y = Math.max(at.view.top - 8, 0);
    const clip = { x, y, width: Math.min(at.view.right + 8, at.vw) - x, height: Math.min(at.view.bottom + 8, at.vh) - y };
    let shown = false;
    if (clip.width >= 2 && clip.height >= 2) {
      const shoot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide', timeout: 5000 });
      const focused = await shoot();
      await page.evaluate(() => { window.__rvFocused = document.activeElement; window.__rvFocused.blur(); });
      const blurred = await shoot();
      await page.evaluate(() => window.__rvFocused.focus({ preventScroll: true }));
      shown = !focused.equals(blurred);
    }
    out.push({ selector: at.selector, name: at.name, rect: at.rect, visible: shown });
  }
  return out;
}

async function axeProbe(page, axeSource) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const result = await window.axe.run(document, { resultTypes: ['violations', 'incomplete'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    const { selector, rect } = window.__rv;
    const undecided = result.incomplete.find((v) => v.id === 'color-contrast')?.nodes.length ?? 0;
    const violations = result.violations.filter((v) => !v.tags.includes('experimental')).filter((v) => v.tags.some((t) => t.startsWith('wcag')) || v.id === 'empty-heading').map((v) => ({
      id: v.id, impact: v.impact, help: v.help, description: v.description,
      nodes: v.nodes.slice(0, 15).map((n) => {
        const el = n.target.length === 1 ? document.querySelector(n.target[0]) : null;
        return { selector: el ? selector(el) : n.target.join(' '), summary: (n.any[0]?.message ?? n.all[0]?.message ?? n.none[0]?.message ?? v.help).slice(0, 200), rect: el ? rect(el) : undefined };
      }),
    }));
    return { violations, undecided };
  });
}

/** Scroll through once so lazy and scroll-revealed content is present, then return to the top. */
async function reveal(page) {
  await page.evaluate(async () => {
    const step = Math.round(innerHeight * 0.8);
    for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 25; y += step, i++) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 100));
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 500));
  }).catch(() => {});
}

export async function collect({ launch, startUrl, mode, authorized, allowLocal = false, maxPages = 5, budgetMs = 150_000, widths = WIDTHS, axe, log = () => {} }) {
  const deadline = Date.now() + budgetMs;
  const startedAt = new Date().toISOString();
  const start = new URL(startUrl);
  const supplied = mode === 'html';
  const proxy = await startFilterProxy({
    allowLocal, upstream: supplied ? undefined : process.env.HTTPS_PROXY || process.env.https_proxy,
    only: supplied ? `${start.hostname}:${start.port}` : undefined,
  });
  let browser;
  const notRun = [];
  const snapshot = { mode, startUrl, authorized: authorized ?? null, startedAt, widths, axeVersion: axe?.version ?? null, pages: [], shots: {}, linkChecks: [], notRun };
  const watchdog = setTimeout(() => browser?.close(), budgetMs + 20_000);
  try {
    browser = await launch({ proxy: { server: proxy.url, bypass: '<-loopback>' } });
    const sameHost = (a, b) => a.replace(/^www\./, '') === b.replace(/^www\./, '');
    let origin = start.origin;

    const open = async (url, width, { reducedMotion = false } = {}) => {
      const context = await browser.newContext({
        viewport: { width, height: HEIGHTS[width] }, isMobile: width < 600, hasTouch: width < 600,
        serviceWorkers: 'block', acceptDownloads: false, ...(reducedMotion ? { reducedMotion: 'reduce' } : {}),
      });
      await lockWrites(context);
      const page = await context.newPage();
      context.on('page', (other) => { if (other !== page) other.close().catch(() => {}); });
      page.on('dialog', (d) => d.dismiss().catch(() => {}));
      // Script crashes, and images that did not arrive.
      const errors = [];
      const lost = new Set();
      page.on('pageerror', (err) => errors.push(String(err.message).split('\n')[0].slice(0, 160)));
      page.on('response', (r) => { if (r.status() >= 400 && r.request().resourceType() === 'image') lost.add(r.url()); });
      page.on('requestfailed', (r) => { if (r.resourceType() === 'image' && !/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) lost.add(r.url()); });
      await page.addInitScript(observePerformance);
      let bytes = 0;
      let heaviest = { url: '', bytes: 0 };
      const urls = new Map();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      cdp.on('Network.requestWillBeSent', (e) => urls.set(e.requestId, e.request.url));
      cdp.on('Network.loadingFinished', (e) => {
        bytes += e.encodedDataLength;
        if (e.encodedDataLength > heaviest.bytes) heaviest = { url: urls.get(e.requestId) ?? '', bytes: e.encodedDataLength };
      });
      try {
        // 'commit' first: a page that submits or reloads itself may never report 'load'.
        const limit = Math.min(30_000, Math.max(deadline - Date.now(), 5000));
        const response = await page.goto(url, { waitUntil: 'commit', timeout: limit });
        await page.waitForLoadState('load', { timeout: Math.min(limit, 15_000) }).catch(() => {});
        await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(1500);
        await page.evaluate(installHelpers);
        return { context, page, cdp, errors, lost, status: response?.status() ?? 0, weight: () => ({ bytes, heaviest }) };
      } catch (err) {
        await context.close();
        throw err;
      }
    };

    const queue = [start.href];
    const visited = new Set();
    // "/" and "/index.html" are one page.
    const same = (url) => url.replace(/\/index\.html?$/i, '/');
    while (queue.length && snapshot.pages.length < maxPages) {
      const url = queue.shift();
      if (visited.has(same(url))) continue;
      visited.add(same(url));
      if (Date.now() > deadline - 8000) { notRun.push({ check: `page ${url}`, reason: 'time budget used up' }); continue; }
      const index = snapshot.pages.length;
      const record = { url, views: {}, focus: [], motion: [], axe: [], perf: null };
      for (const width of widths) {
        if (index && Date.now() > deadline - 6000) { notRun.push({ check: `${url} at ${width}px`, reason: 'time budget used up' }); continue; }
        log(`  ${url} at ${width}px`);
        let tab;
        try {
          tab = await open(url, width);
          const final = new URL(tab.page.url());
          if (index === 0 && tab.status >= 400) throw new Error(`the site answered ${tab.status}, so there is no page to review`);
          if (final.origin !== origin) {
            if (index === 0 && sameHost(final.hostname, start.hostname)) origin = final.origin;
            else throw new Error(`redirects to ${final.origin}; review that address directly if you are authorised to`);
          }
          record.url = final.href;
          record.status = tab.status;
          visited.add(same(final.href));
          if (width === widths[0] && !supplied) {
            record.perf = { viewport: width, ...(await tab.page.evaluate(() => {
              const seen = window.__review;
              const { selector, rect } = window.__rv;
              let cls = 0, window_ = 0, from = 0, last = 0, clsEl = null, worst = 0;
              for (const s of seen.shifts) {
                if (s.t - last > 1000 || s.t - from > 5000) { window_ = 0; from = s.t; }
                window_ += s.v; last = s.t; cls = Math.max(cls, window_);
                if (s.v > worst && s.el?.nodeType === 1) { worst = s.v; clsEl = s.el; }
              }
              return {
                lcp: seen.lcp, lcpSelector: seen.lcpEl ? selector(seen.lcpEl) : null, lcpRect: seen.lcpEl ? rect(seen.lcpEl) : null,
                cls, clsSelector: clsEl ? selector(clsEl) : null,
                longestTaskMs: Math.max(0, ...seen.tasks), blockingMs: seen.tasks.reduce((n, d) => n + Math.max(d - 50, 0), 0),
                renderBlocking: performance.getEntriesByType('resource').filter((e) => e.renderBlockingStatus === 'blocking')
                  // Time added after the page's own response started, so a slow connection is not blamed on the files.
                  .map((e) => ({ url: e.name, endMs: e.responseEnd - (performance.getEntriesByType('navigation')[0]?.responseStart ?? 0) })),
              };
            })), ...tab.weight() };
          }
          if (record.perf) {
            // Images that arrived without reserved room and had content after them move.
            record.perf.unsized = await tab.page.evaluate(() => {
              const { selector, rect, visible } = window.__rv;
              const moved = window.__review.shifts.map((s) => s.el).filter(Boolean);
              return [...document.images].filter((el) => !(el.getAttribute('width') && el.getAttribute('height')) && getComputedStyle(el).aspectRatio === 'auto' && visible(el)
                && moved.some((m) => el.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)).slice(0, 5).map((el) => ({ selector: selector(el), rect: rect(el) }));
            });
          }
          await reveal(tab.page);
          const view = await tab.page.evaluate(probe, width);
          view.shot = `p${index}-${width}`;
          const content = await tab.page.evaluate(contentProbe);
          // A supplied file may have come without its images, so their absence says nothing.
          content.brokenImages = content.brokenImages.filter((i) => (supplied ? i.src.startsWith('data:') && i.empty : i.empty || tab.lost.has(i.src)));
          Object.assign(view, content);
          if (content.truncated) notRun.push({ check: `elements past the first 6000 on ${url} at ${width}px`, reason: 'the page is very large' });
          record.title ??= view.title;
          record.views[width] = view;
          const height = Math.min(Math.max(view.scrollHeight, HEIGHTS[width]), SHOT_MAX_HEIGHT);
          const image = await tab.page.screenshot({ type: 'jpeg', quality: 55, fullPage: true, clip: { x: 0, y: 0, width, height }, animations: 'disabled', scale: 'css', timeout: 15_000 }).catch(() => null);
          if (image) snapshot.shots[view.shot] = { width, height, data: image.toString('base64') };
          // Screenshots small enough for the reading pass to make out.
          if (index === 0 && width !== 768) {
            const tall = HEIGHTS[width] * 2;
            for (let i = 0; i < 4 && i * tall < height; i++) {
              const part = await tab.page.screenshot({ type: 'jpeg', quality: 70, fullPage: true, clip: { x: 0, y: i ? i * tall : 0, width, height: i ? Math.min(tall, height - i * tall) : Math.min(HEIGHTS[width], height) }, animations: 'disabled', scale: 'css', timeout: 10_000 }).catch(() => null);
              if (part) (snapshot.parts ??= []).push({ name: `${width}-${i ? `page-${i + 1}` : 'first-screen'}.jpg`, data: part.toString('base64') });
              if (!i && height > HEIGHTS[width]) {
                const rest = await tab.page.screenshot({ type: 'jpeg', quality: 70, fullPage: true, clip: { x: 0, y: HEIGHTS[width], width, height: Math.min(tall - HEIGHTS[width], height - HEIGHTS[width]) }, animations: 'disabled', scale: 'css', timeout: 10_000 }).catch(() => null);
                if (rest) snapshot.parts.push({ name: `${width}-page-1.jpg`, data: rest.toString('base64') });
              }
            }
          }
          if (axe && width !== 768) {
            try {
              const { violations, undecided } = await axeProbe(tab.page, axe.source);
              record.axe.push(...violations.map((v) => ({ ...v, viewport: width })));
              if (undecided) notRun.push({ check: `contrast of ${undecided} text elements on ${url} at ${width}px`, reason: 'they sit on an image, a gradient or another layer; look at them yourself' });
            }
            catch (err) { notRun.push({ check: `axe on ${url} at ${width}px`, reason: err.message.split('\n')[0] }); }
          }
          if (width === 1440) {
            try { record.focus = (await focusProbe(tab.page, deadline)).map((f) => ({ ...f, viewport: width })); }
            catch (err) { notRun.push({ check: `keyboard focus on ${url}`, reason: plain(err) }); }
          }
          if (width !== 768) {
            try {
              view.dead = await withoutHandlers(tab.cdp, await tab.page.evaluate(deadCandidates));
              Object.assign(view, await tab.page.evaluate(scrollProbe));
            } catch (err) { notRun.push({ check: `dead buttons, covered controls and hidden content on ${url} at ${width}px`, reason: plain(err) }); }
            view.scriptErrors = [...new Set(tab.errors)].filter((e) => !/failed to fetch|networkerror|load failed/i.test(e)).slice(0, 5);
          }
        } catch (err) {
          const reason = plain(err);
          if (index === 0 && !Object.keys(record.views).length) throw new Error(`Cannot review ${url}: ${reason}${proxy.refused.size ? ` (${[...proxy.refused].join('; ')})` : ''}`);
          notRun.push({ check: `${url} at ${width}px`, reason });
        } finally {
          await tab?.context.close().catch(() => {});
        }
      }
      if (!Object.keys(record.views).length) continue;
      if (record.status >= 400 && index) { notRun.push({ check: url, reason: `answered ${record.status}; reported under links, not reviewed` }); continue; }
      if (Date.now() < deadline - 6000) {
        try {
          const tab = await open(record.url, 390, { reducedMotion: true });
          record.motion = (await tab.page.evaluate(motionProbe)).map((m) => ({ ...m, viewport: 390 }));
          await tab.context.close();
        } catch (err) { notRun.push({ check: `reduced motion on ${url}`, reason: err.message.split('\n')[0] }); }
      } else notRun.push({ check: `reduced motion on ${url}`, reason: 'time budget used up' });
      snapshot.pages.push(record);

      if (index === 0 && !supplied) {
        const links = Object.values(record.views).flatMap((v) => v.links);
        const candidates = [...new Set(links.map((l) => l.href.split('#')[0]).filter((h) => {
          try { const u = new URL(h); return u.origin === origin && !u.search && safeToRequest(u) && !FILE_PATH.test(u.pathname); } catch { return false; }
        }))];
        const rank = (h) => { const i = WANTED.findIndex((w) => w.test(new URL(h).pathname)); return i === -1 ? WANTED.length : i; };
        queue.push(...candidates.sort((a, b) => rank(a) - rank(b)));
      }
    }
    for (const url of queue) if (!visited.has(same(url))) { visited.add(same(url)); (snapshot.unvisited ??= []).push(url); }

    if (supplied) {
      notRun.push({ check: 'performance (LCP, CLS, blocking time, weight)', reason: 'supplied HTML is not loaded the way a visitor would load it' });
      notRun.push({ check: 'dead links and other pages', reason: 'supplied-HTML mode opens this one page only' });
      notRun.push({ check: 'external assets', reason: 'only files in the same folder as the HTML are loaded, so styling may differ from the live page' });
    } else {
      // Status of same-origin links, one GET each, at most 40.
      const known = new Map(snapshot.pages.map((p) => [p.url.split('#')[0], p.status]));
      const targets = new Map();
      for (const p of snapshot.pages) {
        for (const [width, view] of Object.entries(p.views)) {
          for (const l of view.links) {
            const href = l.href.split('#')[0];
            let u;
            try { u = new URL(href); } catch { continue; }
            if (u.origin !== origin || !safeToRequest(u) || targets.has(href)) continue;
            targets.set(href, { url: href, from: p.url, selector: l.selector, rect: l.visible ? l.rect : undefined, viewport: Number(width) });
          }
        }
      }
      // The watchdog may already have closed the browser on a very large page.
      const context = await browser.newContext().catch(() => null);
      if (!context && targets.size) notRun.push({ check: `${targets.size} link checks`, reason: 'time budget used up (the page is very large or slow)' });
      let requests = 0;
      for (const [href, target] of context ? targets : []) {
        if (known.has(href)) { snapshot.linkChecks.push({ ...target, status: known.get(href) }); continue; }
        if (requests >= 40 || Date.now() > deadline) { notRun.push({ check: `${targets.size - snapshot.linkChecks.length} link checks`, reason: requests >= 40 ? 'limit of 40 reached' : 'time budget used up' }); break; }
        requests++;
        try {
          // Redirects are followed by hand, and only within this site. Files are asked for by HEAD, not downloaded.
          let at = new URL(href);
          let status = 0;
          for (let hop = 0; hop < 5; hop++) {
            const response = await context.request.fetch(at.href, { method: FILE_PATH.test(at.pathname) ? 'HEAD' : 'GET', timeout: 8000, maxRedirects: 0 });
            status = response.status();
            const location = response.headers().location;
            await response.dispose();
            if (status < 300 || status > 399 || !location) break;
            const next = new URL(location, at);
            if (next.origin !== origin || !safeToRequest(next)) break;
            at = next;
          }
          snapshot.linkChecks.push({ ...target, status });
          if (status === 429) { notRun.push({ check: `${targets.size - snapshot.linkChecks.length} link checks`, reason: 'the site answered 429 (slow down), so the tool stopped' }); break; }
        } catch (err) {
          notRun.push({ check: `link ${href}`, reason: err.message.split('\n')[0] });
        }
      }
      await context?.close();
    }
  } finally {
    clearTimeout(watchdog);
    await browser?.close().catch(() => {});
    await proxy.close();
  }
  if (!axe) notRun.push({ check: 'colour contrast, ARIA, page language, zoom setting (axe-core)', reason: 'axe-core was not found; install it or pass --axe <path to axe.min.js>' });
  notRun.push(
    { check: 'interaction delay (INP), login, checkout', reason: 'not measured; forms, menus and dialogs are tried in the reading pass, with nothing sent' },
  );
  snapshot.blocked = [...proxy.refused];
  snapshot.durationMs = Date.now() - Date.parse(startedAt);
  return snapshot;
}
