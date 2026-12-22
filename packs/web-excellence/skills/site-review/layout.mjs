// In-page probes for layout faults. They run after window.__rv is installed.
// Each returns elements with a rectangle, so every finding can be pictured.

/** Read at the top of the page: broken images, placeholder text, overlapping text, readable elements. */
export function contentProbe() {
  const { selector, rect, visible, name } = window.__rv;
  const all = [...document.body.querySelectorAll('*')].slice(0, 6000);
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
  const boxOf = (el) => (visible(el) ? rect(el) : rect(el.parentElement ?? document.body));

  const brokenImages = [...document.images]
    .filter((el) => (el.currentSrc || el.getAttribute('src')) && el.checkVisibility({ checkVisibilityCSS: true }))
    .map((el) => ({ el, src: el.currentSrc || el.src }))
    .map(({ el, src }) => ({ selector: selector(el), src, empty: el.complete && el.naturalWidth === 0 && !/\.svg(\?|$)|^data:image\/svg/i.test(src), alt: el.getAttribute('alt'), rect: boxOf(el) }));

  const PLACEHOLDER = /lorem ipsum|dolor sit amet|\{\{[^}]{1,40}\}\}|\[(?:your|insert|company|phone|e-?mail)\b[^\]]{0,40}\]/i;
  const placeholders = [];
  const elements = [];
  const folded = [];
  const lines = [];
  for (const el of all) {
    if (el.closest('script, style, noscript, template, svg')) continue;
    const texts = own(el);
    const control = el.matches('a[href], button, input, select, textarea, img, h1, h2, h3');
    if (texts.length && !visible(el) && folded.length < 250) {
      const text = el.textContent.replace(/\s+/g, ' ').trim().slice(0, 400);
      if (text) folded.push({ selector: selector(el), tag: el.tagName.toLowerCase(), text });
    }
    if (!(texts.length || control) || !visible(el)) continue;
    const text = (el.tagName === 'IMG' ? el.alt : el.innerText || el.value || el.getAttribute('placeholder') || name(el)).replace(/\s+/g, ' ').trim().slice(0, 400);
    if (elements.length < 500) elements.push({ selector: selector(el), tag: el.tagName.toLowerCase(), text, rect: rect(el), ...(/^(tel|mailto):/.test(el.closest('a')?.href ?? '') ? { href: el.closest('a').href } : {}) });
    if (!texts.length) continue;
    if (!el.closest('pre, code') && PLACEHOLDER.test(text)) placeholders.push({ selector: selector(el), text: text.match(PLACEHOLDER)[0], rect: rect(el) });
    const s = getComputedStyle(el);
    if (lines.length > 1500 || el.closest('[aria-hidden="true"]') || /rgba\(.*,\s*0\)$|transparent/.test(s.color)) continue;
    let moving = false;
    for (let n = el; n && n !== document.body; n = n.parentElement) moving ||= ['fixed', 'sticky'].includes(getComputedStyle(n).position);
    if (moving) continue;
    // Lines cut off by a box around them, such as a text shortened to four lines, are not on screen.
    let top = -Infinity, bottom = Infinity;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).overflowY === 'visible') continue;
      const box = n.getBoundingClientRect(); top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom);
    }
    for (const node of texts) {
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 4 && r.height > 4 && r.top + r.height / 2 > top && r.top + r.height / 2 < bottom) lines.push({ el, r });
    }
  }

  // Two pieces of text drawn on top of each other. A box with its own background
  // (badge, dropdown) covers on purpose, so it is left out.
  const backed = (el, other) => {
    for (let n = el; n && !n.contains(other); n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none' || !/rgba\(.*,\s*0\)$|transparent/.test(s.backgroundColor)) return true;
    }
    return false;
  };
  const overlaps = [];
  const seen = new Set();
  lines.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < lines.length && overlaps.length < 10; i++) {
    const a = lines[i];
    for (let j = i + 1; j < lines.length && lines[j].r.top < a.r.bottom; j++) {
      const b = lines[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || seen.has(a.el) || seen.has(b.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 4 || h <= 4 || (w * h) / Math.min(a.r.width * a.r.height, b.r.width * b.r.height) < 0.3) continue;
      if (backed(a.el, b.el) || backed(b.el, a.el)) continue;
      seen.add(a.el); seen.add(b.el);
      overlaps.push({ selector: selector(b.el), other: a.el.innerText.trim().slice(0, 40), text: b.el.innerText.trim().slice(0, 40), rect: rect(b.el) });
    }
  }

  return {
    brokenImages, placeholders: placeholders.slice(0, 10), overlaps, elements, folded,
    description: document.querySelector('meta[name="description" i]')?.content?.trim() ?? '',
    truncated: document.body.getElementsByTagName('*').length > 6000,
  };
}

/** Scrolls: content left invisible, covered controls, how much a stuck header takes. */
export async function scrollProbe() {
  const { selector, rect, visible } = window.__rv;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const go = async (y) => { scrollTo({ top: y, behavior: 'instant' }); await wait(350); };
  const stuck = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(n).position)) return n;
    return null;
  };

  // In the normal flow, takes up room, has text, and is still fully transparent after being scrolled to.
  const faded = (el) => Number(getComputedStyle(el).opacity) === 0;
  let suspects = [];
  for (const el of [...document.body.querySelectorAll('*')].slice(0, 6000)) {
    if (!faded(el) || suspects.some((s) => s.contains(el)) || el.closest('[aria-hidden="true"], [inert], dialog, [popover]')) continue;
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (s.visibility === 'hidden' || ['absolute', 'fixed'].includes(s.position) || box.width < 40 || box.height < 16 || el.innerText.trim().length < 20) continue;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(900);
    if (faded(el)) suspects.push(el);
    if (suspects.length >= 8) break;
  }
  // A scene tied to scrolling shows its parts one after another, so go down the whole page once more and watch.
  const kin = new Map(suspects.map((el) => [el, [...el.parentElement.children].filter((o) => o !== el && o.className === el.className && o.tagName === el.tagName)]));
  const hidden = new Set(), shown = new Set();
  const step = Math.max(innerHeight * 0.25, document.documentElement.scrollHeight / 80);
  for (let y = 0; suspects.length && y < document.documentElement.scrollHeight; y += step) {
    scrollTo({ top: y, behavior: 'instant' });
    await wait(130);
    for (const o of new Set([...kin.values()].flat())) (faded(o) ? hidden : shown).add(o);
    suspects = suspects.filter(faded);
  }
  // Fades can lag behind the jumps above. When siblings of the same kind come and go, this one is part of their scene.
  suspects = suspects.filter((el) => !kin.get(el).some((o) => hidden.has(o) && shown.has(o)));
  const invisible = suspects.map((el) => ({ selector: selector(el), text: el.innerText.trim().slice(0, 100), rect: rect(el) }));

  // A control under a fixed layer that scrolling cannot move out of the way.
  const covered = [];
  const controls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea')].slice(0, 1500);
  for (const y of [0, document.documentElement.scrollHeight]) {
    await go(y);
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (covered.length >= 10 || r.width < 8 || r.height < 8 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth || !visible(el)) continue;
      const mine = stuck(el);
      if (y === 0 && !mine) continue;
      const tops = [0.25, 0.5, 0.75].map((f) => document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2));
      const cover = tops.every((t) => t && !el.contains(t) && !t.contains(el)) && stuck(tops[1]);
      // At the bottom of the page only a bar at the bottom is in the way; anything
      // under a top header can still be scrolled down into view.
      if (cover && y > 0 && cover.getBoundingClientRect().bottom < innerHeight - 2) continue;
      if (cover && cover !== mine && !cover.contains(el) && !covered.some((c) => c.selector === selector(el))) {
        covered.push({ selector: selector(el), by: selector(cover), name: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40), rect: rect(el) });
      }
    }
  }

  // How much of the screen stays taken by bars stuck to the top, once scrolled.
  await go(Math.min(innerHeight, document.documentElement.scrollHeight - innerHeight));
  let header = null;
  for (const el of document.body.querySelectorAll('*')) {
    if (!['fixed', 'sticky'].includes(getComputedStyle(el).position) || !visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.top > 2 || r.width < innerWidth * 0.9 || r.height > innerHeight * 0.9) continue;
    const share = r.bottom / innerHeight;
    // Pictured where it sits at the top of the page.
    if (!header || share > header.share) header = { el, selector: selector(el), share, height: Math.round(r.bottom) };
  }
  await go(0);
  if (header) { header.rect = rect(header.el); delete header.el; }
  return { invisible, covered, header };
}

/** Links and buttons that may do nothing. Listeners are checked from outside the page. */
export function deadCandidates() {
  const { selector, rect, visible, name } = window.__rv;
  const out = [];
  for (const el of document.querySelectorAll('a[href], button')) {
    if (out.length >= 30 || !visible(el)) continue;
    let why = null;
    if (el.tagName === 'A') {
      const raw = el.getAttribute('href').trim();
      if (raw === '' || raw === '#' || /^javascript:\s*(void\s*\(?0\)?)?;?$/i.test(raw)) why = `href="${raw}"`;
      else if (/^#[^/!]+$/.test(raw)) {
        let id = raw.slice(1);
        try { id = decodeURIComponent(id); } catch { /* keep as written */ }
        if (id.toLowerCase() !== 'top' && !document.getElementById(id) && !document.getElementsByName(id).length) why = `href="${raw}" and nothing on the page has that id`;
      }
      if (why && ['fixed', 'sticky'].includes(getComputedStyle(el).position)) why = null;
      if (el.getAttribute('role') === 'button' || el.hasAttribute('aria-controls') || el.hasAttribute('aria-expanded')) why = null;
    } else if (!el.form && !['popovertarget', 'commandfor', 'aria-controls', 'aria-expanded', 'aria-haspopup', 'disabled'].some((a) => el.hasAttribute(a)) && !el.closest('summary, label, a')) {
      why = 'a button outside any form';
    }
    if (why) out.push({ selector: selector(el), name: name(el).slice(0, 40), why, rect: rect(el) });
  }
  return out;
}

/**
 * Keep only candidates with no handler anywhere from the element up to window.
 * A page that delegates clicks to a parent makes this unknowable, so those are dropped.
 */
export async function withoutHandlers(cdp, candidates) {
  const CLICK = /^(click|mousedown|mouseup|pointerdown|pointerup|touchstart|touchend)$/;
  const out = [];
  for (const c of candidates) {
    const { result: page } = await cdp.send('Runtime.evaluate', { expression: 'document' });
    const { result } = await cdp.send('Runtime.callFunctionOn', {
      objectId: page.objectId, arguments: [{ value: c.selector }],
      functionDeclaration: 'function (selector) { const chain = []; for (let n = this.querySelector(selector); n; n = n.parentNode) chain.push(n); chain.push(window); return chain.some((n) => n.onclick) ? [] : chain; }',
    });
    const { result: props } = await cdp.send('Runtime.getProperties', { objectId: result.objectId, ownProperties: true });
    const nodes = props.filter((p) => /^\d+$/.test(p.name) && p.value?.objectId);
    let handled = !nodes.length;
    for (const node of nodes) {
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: node.value.objectId });
      if (listeners.some((l) => CLICK.test(l.type))) { handled = true; break; }
    }
    if (!handled) out.push(c);
  }
  return out;
}
