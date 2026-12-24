// Pure: snapshot (from collect.mjs) -> findings. No browser, no network.
import { CHECKS, skill, axeSource } from './catalog.mjs';

// Thresholds. The ones without an external source are listed in SKILL.md.
const SHOT_LIMIT = 8000; // height of the stored screenshots, see collect.mjs
export const LIMITS = {
  smallTextPx: 14, smallTextShare: 0.25, charsPerLine: 100, formFields: 7, inputPx: 16,
  lcpMs: 2500, clsScore: 0.1, blockingMs: 200, weightBytes: 2667 * 1024, renderBlockingMs: 1000,
  imageRatio: 3, imageWastePixels: 300_000, headerShare: 0.25, unsizedShift: 0.02,
};

const GENERIC_LINKS = new Set(['click here', 'click this', 'go', 'here', 'information', 'learn more', 'more',
  'more info', 'more information', 'right here', 'read more', 'see more', 'start', 'this', 'details', 'link']);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const linkName = (s) => clean(s).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').trim();

/** Raw hits for one page at one width. `start` is true for the start page. */
function viewHits(view, width, start) {
  const hits = [];
  const add = (check, severity, basis, selector, value, rect) => hits.push({ check, severity, basis, selector, value, rect });
  const phone = width < 600;

  if (view.scrollWidth > width + 1) {
    const culprits = view.overflowers?.length ? view.overflowers : [{ selector: 'html' }];
    for (const o of culprits.slice(0, 5)) {
      add('overflow', phone ? 4 : 3, 'measured', o.selector, `page is ${view.scrollWidth}px wide in a ${width}px window`, o.rect);
    }
  }
  const each = (list, check, severity, value) => { for (const t of list ?? []) add(check, severity, 'measured', t.selector, value(t), t.rect); };
  each(view.brokenImages, 'broken-image', 3, (t) => `did not load: ${t.src}`);
  each(view.dead, 'dead-control', 4, (t) => `"${clean(t.name)}" does nothing when pressed: ${t.why}`);
  each(view.placeholders, 'placeholder-text', 3, (t) => `"${clean(t.text)}" is still on the page`);
  each(view.covered, 'covered-control', 4, (t) => `"${clean(t.name)}" is hidden under ${t.by}`);
  each(view.overlaps, 'text-overlap', 3, (t) => `"${clean(t.text)}" is drawn over "${clean(t.other)}"`);
  each(view.invisible, 'invisible-content', 4, (t) => `"${clean(t.text)}" stays fully transparent`);
  if (phone && view.header?.share > LIMITS.headerShare) add('tall-header', view.header.share > 0.4 ? 3 : 2, 'measured', view.header.selector, `${view.header.height}px stays stuck to the top, ${Math.round(view.header.share * 100)}% of the screen`, view.header.rect);
  if (view.description === '') add('no-description', 1, 'measured', 'head', 'no meta description');
  for (const e of view.scriptErrors ?? []) add('script-error', 2, 'measured', 'script', e);
  for (const t of view.clipped ?? []) add('clipped-text', 3, 'measured', t.selector, `"${clean(t.text).slice(0, 80)}"`, t.rect);

  const total = (view.textBlocks ?? []).reduce((n, b) => n + b.chars, 0);
  const small = (view.textBlocks ?? []).filter((b) => b.fontSize < LIMITS.smallTextPx);
  const smallChars = small.reduce((n, b) => n + b.chars, 0);
  if (phone && smallChars >= 100 && smallChars / total > LIMITS.smallTextShare) {
    const first = small[0];
    add('small-text', 2, 'measured', first.selector, `${Math.round((100 * smallChars) / total)}% of running text is under ${LIMITS.smallTextPx}px (smallest ${Math.min(...small.map((b) => b.fontSize))}px)`, first.rect);
  }
  if (width >= 700) {
    for (const b of view.textBlocks ?? []) {
      const perLine = Math.round(b.chars / Math.max(b.lines, 1));
      if (b.chars >= 120 && perLine > LIMITS.charsPerLine) add('line-length', 2, 'measured', b.selector, `about ${perLine} characters per line`, b.rect);
    }
  }
  for (const t of view.smallTargets ?? []) add('target-size', phone ? 3 : 2, 'heuristic', t.selector, `${t.w} by ${t.h}px "${clean(t.name).slice(0, 40)}"`, t.rect);
  for (const i of view.images ?? []) {
    if (i.alt === null && !i.decorative) add('img-alt', 3, 'measured', i.selector, i.src, i.rect);
  }
  for (const f of view.fields ?? []) {
    if (!f.labelled) add('field-label', 3, 'measured', f.selector, f.placeholder ? `only a placeholder: "${clean(f.placeholder)}"` : `${f.type} field without a name`, f.rect);
    if (phone && f.textEntry && f.fontSize < LIMITS.inputPx) add('input-font', 2, 'measured', f.selector, `${f.fontSize}px`, f.rect);
  }
  const forms = new Map();
  for (const f of view.fields ?? []) forms.set(f.form, [...(forms.get(f.form) ?? []), f]);
  for (const fields of forms.values()) {
    // A calculator or a filter asks for choices, not for details about the visitor.
    if (!fields.some((f) => ['text', 'email', 'tel', 'textarea', 'password'].includes(f.type))) continue;
    if (fields.length > LIMITS.formFields) add('form-length', 2, 'heuristic', fields[0].selector, `${fields.length} fields in one form`, fields[0].rect);
  }
  const headings = view.headings ?? [];
  const h1s = headings.filter((h) => h.level === 1);
  if (!h1s.length) add('h1-missing', 2, 'measured', 'body', 'no h1 element');
  headings.forEach((h, i) => {
    if (i && h.level > headings[i - 1].level + 1) add('heading-order', 2, 'measured', h.selector, `h${headings[i - 1].level} is followed by h${h.level} "${clean(h.text).slice(0, 60)}"`, h.rect);
  });
  for (const l of view.links ?? []) {
    if (/^(en|$)/i.test(view.lang ?? '') && GENERIC_LINKS.has(linkName(l.name))) add('generic-link', 2, 'measured', l.selector, `"${clean(l.name)}" goes to ${l.href}`, l.rect);
  }
  if (view.ctas) {
    const filled = view.ctas.filter((b) => b.style === 'filled');
    if (start && phone && !view.ctas.length) add('no-primary-action', 3, 'heuristic', 'body', 'no button-like link or button visible on the first screen');
    const groups = new Map();
    for (const b of filled) groups.set(b.fill, [...(groups.get(b.fill) ?? []), b]);
    for (const group of groups.values()) {
      const distinct = [...new Map(group.map((b) => [b.target || b.name, b])).values()];
      if (phone && distinct.length >= 3) add('competing-cta', 3, 'heuristic', distinct[0].selector, distinct.map((b) => `"${clean(b.name)}"`).join(', '), distinct[0].rect);
    }
  }
  return hits;
}

/** Hits from the one-per-page measurements: focus, motion, performance, axe, images. */
function pageHits(page) {
  const hits = [];
  const add = (check, severity, basis, selector, value, rect, viewport, extra) => hits.push({ check, severity, basis, selector, value, rect, viewport, ...extra });

  for (const f of page.focus ?? []) {
    if (!f.visible) add('focus-visible', 3, 'measured', f.selector, `no visible change when focused with Tab ("${clean(f.name).slice(0, 40)}")`, f.rect, f.viewport);
  }
  for (const m of page.motion ?? []) {
    add('reduced-motion', 2, 'measured', m.selector, `${m.name || 'animation'} moves for ${m.infinite ? 'ever' : `${Math.round(m.ms / 1000)}s`} with reduced motion on`, m.rect, m.viewport);
  }

  // Judge image size against the largest size it is shown at on any width.
  const shown = new Map();
  for (const [width, view] of Object.entries(page.views ?? {})) {
    for (const i of view.images ?? []) {
      const prev = shown.get(i.src);
      if (!prev || i.w * i.h > prev.w * prev.h) shown.set(i.src, { ...i, viewport: Number(width) });
    }
  }
  for (const i of shown.values()) {
    const waste = i.naturalW * i.naturalH - 4 * i.w * i.h; // 2x screens need 4x the pixels
    if (i.w > 1 && !i.vector && i.naturalW > i.w * LIMITS.imageRatio && waste > LIMITS.imageWastePixels) {
      add('oversized-image', 2, 'measured', i.selector, `${i.naturalW}x${i.naturalH} file shown at ${i.w}x${i.h} or smaller`, i.rect, i.viewport);
    }
  }

  const p = page.perf;
  if (p) {
    for (const i of p.cls >= LIMITS.unsizedShift ? p.unsized ?? [] : []) add('unsized-image', 2, 'measured', i.selector, `no width and height, and the content after it moved (CLS ${p.cls.toFixed(2)})`, i.rect, p.viewport);
    if (p.lcp > LIMITS.lcpMs) add('lcp', p.lcp > 4000 ? 4 : 3, 'measured', p.lcpSelector || 'body', `LCP ${(p.lcp / 1000).toFixed(1)}s (lab, one load)`, p.lcpRect, p.viewport);
    if (p.cls > LIMITS.clsScore) add('cls', p.cls > 0.25 ? 3 : 2, 'measured', p.clsSelector || 'body', `CLS ${p.cls.toFixed(2)} (lab, one load)`, undefined, p.viewport);
    if (p.blockingMs > LIMITS.blockingMs) add('long-tasks', p.blockingMs > 600 ? 3 : 2, 'measured', 'body', `${Math.round(p.blockingMs)}ms of blocking time, longest task ${Math.round(p.longestTaskMs)}ms`, undefined, p.viewport);
    if (p.bytes > LIMITS.weightBytes) add('page-weight', p.bytes > 2 * LIMITS.weightBytes ? 3 : 2, 'measured', p.heaviest?.url || 'body', `${(p.bytes / 1048576).toFixed(1)} MB transferred on first load`, undefined, p.viewport);
    for (const r of p.renderBlocking ?? []) {
      if (r.endMs > LIMITS.renderBlockingMs) add('render-blocking', 2, 'measured', r.url, `held the first paint until ${(r.endMs / 1000).toFixed(1)}s`, undefined, p.viewport);
    }
  }
  return hits;
}

// axe rules that repeat a check above; everything else it reports is kept.
const COVERED_BY_DOM = new Set(['image-alt', 'label', 'select-name', 'heading-order', 'page-has-heading-one', 'target-size']);
const AXE_SEVERITY = { minor: 1, moderate: 2, serious: 3, critical: 4 };

export function runChecks(snapshot) {
  const hits = [];
  for (const [index, page] of (snapshot.pages ?? []).entries()) {
    for (const [width, view] of Object.entries(page.views ?? {})) {
      for (const h of viewHits(view, Number(width), index === 0)) hits.push({ ...h, page: page.url, viewport: Number(width), shot: view.shot });
    }
    for (const h of pageHits(page)) hits.push({ ...h, page: page.url, shot: page.views?.[h.viewport]?.shot });
    for (const v of page.axe ?? []) {
      if (COVERED_BY_DOM.has(v.id)) continue;
      for (const node of v.nodes) {
        hits.push({
          check: v.id === 'color-contrast' ? 'contrast' : `axe-${v.id}`,
          severity: AXE_SEVERITY[v.impact] ?? 2, basis: 'measured', selector: node.selector,
          value: node.summary, rect: node.rect, page: page.url, viewport: v.viewport, shot: page.views?.[v.viewport]?.shot, axe: v,
        });
      }
    }
  }
  for (const link of snapshot.linkChecks ?? []) {
    if (link.status === 404 || link.status === 410 || link.status >= 500) {
      hits.push({ check: 'dead-link', severity: 3, basis: 'measured', selector: link.selector, value: `${link.url} answered ${link.status}`, page: link.from, viewport: link.viewport, rect: link.rect, shot: snapshot.pages.find((p) => p.url === link.from)?.views?.[link.viewport]?.shot });
    }
  }
  for (const t of snapshot.tryout ?? []) {
    if (!t.fault) continue;
    const viewport = t.kind === 'keyboard' ? 1440 : 390;
    hits.push({ check: t.fault, severity: t.fault === 'form-wiped' || t.fault === 'mouse-only' ? 3 : 4, basis: 'measured', selector: t.selector, value: `${t.did}: ${t.got}`, page: t.page, viewport, shot: t.shot ?? snapshot.pages.find((p) => p.url === t.page)?.views?.[viewport]?.shot });
  }
  return group(hits, snapshot.axeVersion);
}

// The accessibility rules most sites break, in words the owner of the site can act on: title, why, fix.
const AXE_PLAIN = {
  'color-contrast': ['Text is hard to read against its background', 'Low contrast text disappears on a phone outdoors and for people with low vision.', 'Darken the text or lighten the background to at least 4.5:1 (3:1 for large text).'],
  'label-content-name-mismatch': ['Some buttons or links are announced differently from what they show', 'People who control a site by voice say the words they see. When the hidden label (aria-label) differs, nothing happens.', 'Remove the aria-label, or start it with the words shown on the button or link.'],
  'button-name': ['Some buttons have no name', 'A screen reader only says "button", so blind visitors cannot tell what it does.', 'Put text in the button, or add an aria-label that says what it does.'],
  'link-name': ['Some links have no name', 'A screen reader only says "link", so blind visitors cannot tell where it goes.', 'Put text in the link, add an aria-label, or give the image inside it alternative text.'],
  'link-in-text-block': ['Links inside text can only be told apart by colour', 'People who do not see the colour difference miss the link.', 'Underline links that sit inside a paragraph.'],
  'html-has-lang': ['The page does not say which language it is in', 'Screen readers may read it with the wrong pronunciation.', 'Add the language to the html tag, for example lang="en".'],
  'document-title': ['The page has no title', 'The browser tab and search results have nothing to show.', 'Add a title that names the page and the business.'],
  'meta-viewport': ['Visitors cannot zoom in on a phone', 'People who need larger text cannot read the page.', 'Remove user-scalable=no and maximum-scale from the viewport tag.'],
  'frame-title': ['Embedded content has no title', 'A screen reader cannot say what the embedded video, map or form is.', 'Add a title to each iframe that says what it contains.'],
};

function axeMeta(hit, axeVersion) {
  const [title, why, fix] = AXE_PLAIN[hit.axe.id] ?? [hit.axe.help, 'This makes the page harder to use with a screen reader, a keyboard or a voice.', `Give your developer this rule name, which explains the repair: "${hit.axe.id}" (axe-core).`];
  return {
    category: 'accessibility',
    title,
    effort: 'S',
    slug: 'web-design-guidelines',
    source: axeSource(axeVersion ?? 'unknown', hit.axe.help),
    why,
    fix,
  };
}

/** One finding per root cause (the check id), with every place it was seen. */
function group(hits, axeVersion) {
  const byCheck = new Map();
  for (const h of hits) byCheck.set(h.check, [...(byCheck.get(h.check) ?? []), h]);
  return [...byCheck].map(([id, list]) => {
    const worst = [...list].sort((a, b) => b.severity - a.severity || a.viewport - b.viewport)[0];
    const meta = CHECKS[id] ?? axeMeta(worst, axeVersion);
    const elements = new Map();
    for (const h of list) {
      const key = `${h.page} ${h.selector}`;
      const seen = elements.get(key);
      if (seen) { if (!seen.viewports.includes(h.viewport)) seen.viewports.push(h.viewport); continue; }
      elements.set(key, { page: h.page, selector: h.selector, value: h.value, viewports: [h.viewport] });
    }
    // The words, the address and the picture must come from one place. An equally bad place that can be pictured is
    // the better example; a milder one is not, so then the worst goes without a picture.
    // A finding about the whole page has no rectangle and gets the page's first screen.
    const markable = (h) => h.rect && h.shot && h.rect.w > 0 && h.rect.y + h.rect.h < SHOT_LIMIT;
    const equals = [worst, ...list.filter((h) => h.severity === worst.severity)];
    const shown = equals.find(markable) ?? worst;
    const evidence = { page: shown.page, viewport: shown.viewport, selector: shown.selector, value: shown.value };
    if (markable(shown)) evidence.screenshot = { shot: shown.shot, rect: shown.rect };
    else if (shown.shot && !shown.rect) evidence.screenshot = { shot: shown.shot };
    return {
      id, category: meta.category, title: meta.title, severity: worst.severity, basis: worst.basis, effort: meta.effort,
      count: elements.size,
      pages: [...new Set(list.map((h) => h.page))],
      viewports: [...new Set(list.map((h) => h.viewport))].sort((a, b) => a - b),
      evidence, instances: [...elements.values()].slice(0, 8),
      why: meta.why, fix: meta.fix, skill: skill(meta.slug), source: meta.source,
    };
  });
}
