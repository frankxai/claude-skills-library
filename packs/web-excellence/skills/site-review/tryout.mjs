// Uses the start page the way a visitor would and writes down what happened:
// opens what is folded, sends the forms, tries the options, plays the media and
// walks the page with Tab. Facts only; whether something is wrong is judged by
// the reader, except where `fault` names a check from catalog.mjs. Nothing is
// sent (see session.mjs).
import { openPage } from './session.mjs';

const BROKEN = /\bNaN\b|\bundefined\b|\[object \w+\]|\bInfinity\b|Invalid Date/;
const TOTAL = '\\b(sub ?total|total|totale|totaal|summe|gesamt|somme|suma)\\b';
const RISKY = /log ?out|sign ?out|delete|remove account|unsubscribe|\bpay\b|buy now|checkout|place order/i;

// What is left of a phone's screen between the bars of its browser.
const SMALL_PHONE = 664;

/** Correct details, written the way people write them. */
const PEOPLE = {
  de: { name: 'Jörg Müller-Lüdenscheidt', tel: '+49 151 2345 6789', post: '10115', city: 'Berlin', street: 'Torstraße 12a' },
  nl: { name: "Anna van 't Hof", tel: '+31 6 1234 5678', post: '1012 ab', city: 'Amsterdam', street: 'Prinsengracht 12-2' },
  fr: { name: 'Zoé Lefèvre', tel: '+33 6 12 34 56 78', post: '75011', city: 'Paris', street: '12 bis rue Oberkampf' },
  es: { name: 'Íñigo Muñoz', tel: '+34 612 34 56 78', post: '28004', city: 'Madrid', street: 'Calle Fuencarral 12' },
  en: { name: "Zoë O'Neill", tel: '+44 7700 900 123', post: 'sw1a 1aa', city: 'London', street: 'Flat 2, 12 Mill Lane' },
};

/** In the page: helpers the steps below share. */
function helpers() {
  const shown = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
  const label = (el) => (el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => id && document.getElementById(id)?.innerText).filter(Boolean).join(' ') || [...(el.labels ?? [])].map((l) => l.innerText).join(' ') || el.innerText || el.placeholder || el.closest('tr, li')?.innerText || el.name || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 80);
  /** How often each piece of text is showing, so a menu entry that is also in the footer still counts as new. */
  const lines = () => {
    const count = new Map();
    const add = (raw) => {
      const t = raw.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (/[\p{L}\p{N}]/u.test(t)) count.set(t, (count.get(t) ?? 0) + 1);
    };
    const visit = (el) => {
      if (el.matches('script, style, noscript, template, svg, textarea') || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return;
      // The choices in a list are words a visitor can read, and they may change with another field.
      if (el.matches('select')) return add(`choices in "${label(el)}": ${[...el.options].slice(0, 12).map((o) => o.text.trim()).join(' / ')}`);
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
      // "Total <b>£10</b>" is one piece; a box that also holds fields, buttons or paragraphs is not.
      if (own.length && !el.querySelector('button, input, select, textarea, p, div, li, td, label, a')) return add(el.innerText);
      own.forEach((n) => add(n.data));
      for (const child of el.children) visit(child);
    };
    visit(document.body);
    return count;
  };
  const selector = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
      const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [];
      parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
    }
    return parts.join(' > ');
  };
  window.__try = { shown, label, lines, selector };
}

const before = (page) => page.evaluate(() => { window.__tryLines = window.__try.lines(); });
/** What appeared and what went since `before`. */
const news = (page) => page.evaluate(() => {
  const was = window.__tryLines, now = window.__try.lines();
  const more = (a, b) => [...a].filter(([t, n]) => n > (b.get(t) ?? 0)).map(([t]) => t);
  return { showed: more(now, was), hid: more(was, now) };
});
const NONE = { showed: [], hid: [] };
/** A cut list says so. Otherwise a reader takes what was left out for missing. */
const quote = (list, max = 14) => list.slice(0, max).map((t) => `"${t}"`).join(', ') + (list.length > max ? ` and ${list.length - max} more lines` : '');
const change = ({ showed, hid }) => [showed.length ? `showed ${quote(showed)}` : '', hid.length ? `hid ${quote(hid)}` : ''].filter(Boolean).join('; ') || 'no words appeared or disappeared';

/** Anything that covers most of the window: can its last control be reached? */
const layerFit = (page) => page.evaluate(async () => {
  const { shown, label } = window.__try;
  const layer = [...document.querySelectorAll('dialog[open], [role=dialog], [aria-modal=true], body *')].find((el) => {
    if (!shown(el) || el.closest('header')) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return (el.matches('dialog[open], [role=dialog], [aria-modal=true]') || s.position === 'fixed') && r.width * Math.min(r.height, innerHeight) > innerWidth * innerHeight * 0.4;
  });
  if (!layer) return null;
  const controls = [...layer.querySelectorAll('button, a[href], input, select, textarea')].filter(shown);
  const last = controls.reduce((a, b) => (!a || b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a), null);
  if (!last || last.getBoundingClientRect().bottom <= innerHeight) return { cut: false };
  const places = [];
  for (let n = last; n; n = n.parentElement) places.push([n, n.scrollTop]);
  last.scrollIntoView({ block: 'center', behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 150));
  const r = last.getBoundingClientRect();
  // scrollIntoView also moves boxes a finger cannot scroll, so ask whether anything on the way can be scrolled.
  let scrolls = false;
  for (let n = last.parentElement; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (n.scrollHeight > n.clientHeight + 2 && (['auto', 'scroll'].includes(s.overflowY) || (n === document.documentElement && s.overflowY === 'visible' && getComputedStyle(document.body).overflowY === 'visible' && getComputedStyle(layer).position !== 'fixed'))) scrolls = true;
  }
  // Back to what the visitor saw, for the picture.
  for (const [n, top] of places) n.scrollTop = top;
  return { cut: !scrolls || r.top > innerHeight, control: label(last) };
});

async function openThings({ page, messages }, at, add, url) {
  const targets = await page.evaluate(() => {
    const { shown, label, selector } = window.__try;
    return [...document.querySelectorAll('summary, button, [role=button], [role=tab], a[href^="#"]')]
      .filter((el) => shown(el) && !el.closest('form') && !el.disabled && !(el.tagName === 'A' && !el.matches('[aria-haspopup], [aria-expanded], [role]') && document.querySelector(CSS.supports('selector(#a)') && el.hash.length > 1 ? `#${CSS.escape(decodeURIComponent(el.hash.slice(1)))}` : 'x-none')))
      .slice(0, 14).map((el) => ({ selector: selector(el), name: label(el) }));
  });
  for (const t of targets.filter((x) => !RISKY.test(x.name))) {
    if (Date.now() > at) return;
    const el = page.locator(t.selector);
    await before(page);
    await page.evaluate(() => { for (const m of window.__played) m.pause(); window.__played.length = 0; });
    if (!(await el.click({ timeout: 1500 }).then(() => true, () => false))) continue;
    await page.waitForTimeout(350);
    if (page.url().split('#')[0] !== url.split('#')[0]) { await add({ kind: 'open', name: t.name, selector: t.selector, did: `pressed "${t.name}" on a phone`, got: `went to ${page.url()}` }); return page.goto(url).then(() => page.evaluate(helpers)); }
    const fit = await layerFit(page);
    const changed = await news(page);
    // Silence alone proves nothing: this browser may lack the decoder. A file the site does not have does.
    const played = await page.evaluate(() => window.__played[0]?.currentSrc ?? null);
    if (played !== null) await page.waitForTimeout(800);
    const missing = messages.find((m) => played && m.startsWith('answered') && m.endsWith(`: ${played}`));
    if (missing) await add({ kind: 'media', fault: 'dead-media', name: t.name, selector: t.selector, did: `pressed "${t.name}"`, got: `the site ${missing}, so nothing plays` });
    else if (fit?.cut) await add({ kind: 'layer', fault: 'cut-layer', name: t.name, selector: t.selector, did: `opened "${t.name}" on a phone`, got: `it is taller than the screen and does not scroll, so "${fit.control}" cannot be reached` });
    else if (changed.showed.length || changed.hid.length || played === null) await add({ kind: 'open', name: t.name, selector: t.selector, did: `pressed "${t.name}" on a phone`, got: change(changed) });
    await page.keyboard.press('Escape');
    if (fit) { await page.goto(url).catch(() => {}); await page.waitForTimeout(300); await page.evaluate(helpers); }
  }
}

async function tryOptions(page, at, add) {
  const fields = await page.evaluate(() => {
    const { shown, label, selector } = window.__try;
    return [...document.querySelectorAll('select, input[type=radio], input[type=number], input[type=range], input[type=checkbox]')].filter((el) => shown(el) || el.labels?.length).slice(0, 14)
      .map((el) => ({ selector: selector(el), name: label(el), type: el.tagName === 'SELECT' ? 'select' : el.type, options: el.tagName === 'SELECT' ? [...el.options].slice(0, 8).map((o) => ({ value: o.value, text: o.text.trim() })) : null, min: el.min, max: el.max }));
  });
  for (const f of fields) {
    const values = f.type === 'select' ? f.options : f.type === 'number' || f.type === 'range' ? [...new Set([f.min || '1', '2', '3', f.max || '10'])].map((v) => ({ value: v, text: v })) : f.type === 'checkbox' ? [{ value: 'on', text: 'pressed once' }, { value: 'off', text: 'pressed again' }] : [{ value: 'on', text: 'chosen' }];
    const seen = [];
    const was = await page.evaluate((s) => document.querySelector(s)?.value, f.selector);
    for (const v of values) {
      if (Date.now() > at) return;
      await before(page);
      const done = await page.evaluate(({ s, v: value, type }) => {
        const el = document.querySelector(s);
        if (!el) return false;
        if (type === 'radio' || type === 'checkbox') { (el.labels?.[0] ?? el).click(); return true; }
        const proto = type === 'select' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }, { s: f.selector, v: v.value, type: f.type });
      if (!done) break;
      await page.waitForTimeout(120);
      const changed = await news(page);
      const broken = changed.showed.find((t) => BROKEN.test(t));
      if (broken) { await add({ kind: 'option', fault: 'broken-result', name: f.name, selector: f.selector, did: `set "${f.name}" to "${v.text}"`, got: `the page shows "${broken}"` }); break; }
      if (changed.showed.length || changed.hid.length) {
        const totals = await page.evaluate((re) => [...window.__try.lines().keys()].filter((t) => new RegExp(re, 'i').test(t) && /\d/.test(t)).slice(0, 4), TOTAL);
        seen.push(`${v.text}: ${quote(changed.showed, 5) || 'no new words'}${totals.length ? ` (totals now: ${quote(totals)})` : ''}`);
      } else if (v.value === 'off' && seen.length) seen.push(`${v.text}: no words appeared or disappeared`);
    }
    // Put it back, so the next field is tried on its own.
    if (f.type === 'select' || f.type === 'number' || f.type === 'range') {
      await page.evaluate(({ s, was: value }) => { const el = document.querySelector(s); if (el) { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }, { s: f.selector, was }).catch(() => {});
      const priced = await page.evaluate(() => /[€$£]\s?\d|\d\s?€/.test(document.querySelector('form, output, [aria-live]')?.innerText ?? '')).catch(() => false);
      if (!seen.length && priced && values.length > 1) await add({ kind: 'option', name: f.name, selector: f.selector, did: `tried ${values.map((v) => `"${v.text}"`).join(', ').slice(0, 200)} in "${f.name}"`, got: 'no price or other text on the page changed' });
    }
    if (seen.length) await add({ kind: 'option', name: f.name, selector: f.selector, did: `tried the values of "${f.name}"`, got: seen.join('; ').slice(0, 900) });
  }
}

async function sendForms(page, at, add, url, blocked) {
  const forms = await page.evaluate(() => [...document.forms].filter((f) => [...f.elements].some((el) => window.__try.shown(el) && el.matches('input:not([type=hidden]), textarea, select'))).slice(0, 3).map((f) => ({ selector: window.__try.selector(f), search: !!f.querySelector('[type=search], [role=search]') || f.role === 'search', login: !!f.querySelector('[type=password]') })));
  for (const form of forms) {
    if (Date.now() > at || form.search || form.login) continue;
    for (const attempt of ['empty', 'mistake', 'correct']) {
      const empty = attempt === 'empty';
      await page.goto(url).catch(() => {});
      await page.waitForTimeout(400);
      await page.evaluate(helpers);
      const typed = empty ? [] : await page.evaluate(({ s, people, mistake }) => {
        const root = document.querySelector(s);
        const me = { ...(people[document.documentElement.lang.slice(0, 2).toLowerCase()] ?? people.en) };
        // A local business may only take its own area, so use an area the page names.
        const area = document.body.textContent.match(/\b([A-Z]{1,2}\d{1,2})\b(?=[\s,.)]|$)/)?.[1];
        const digits = document.body.textContent.match(/\b(\d{5}|\d{4} ?[A-Z]{2})\b/)?.[1];
        if (/^sw/.test(me.post) && area) me.post = `${area.toLowerCase()} 5qa`;
        else if (!/^sw/.test(me.post) && digits) me.post = digits;
        const out = [];
        const done = new Set();
        for (const el of root?.elements ?? []) {
          if (!el.matches('input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select') || el.disabled || el.readOnly) continue;
          const hint = `${el.name} ${el.id} ${el.autocomplete} ${el.placeholder ?? ''} ${window.__try.label(el)}`.toLowerCase();
          let value;
          if (el.type === 'radio') { if (done.has(el.name)) continue; done.add(el.name); el.click(); out.push(`${window.__try.label(el)} (chosen)`); continue; }
          if (el.type === 'checkbox') { if (!el.checked) el.click(); continue; }
          if (el.type === 'file') continue;
          // A field no visitor sees is a spam trap; filling it in makes the site drop the message.
          const box = el.getBoundingClientRect();
          if (!window.__try.shown(el) || el.tabIndex < 0 || el.closest('[aria-hidden=true]') || box.right < 0 || box.bottom + scrollY < 0) continue;
          if (el.tagName === 'SELECT') value = [...el.options].findLast((o) => o.value && !o.disabled)?.value; // the first is often the only one its maker tried
          else if (el.type === 'email' || /mail/.test(hint)) value = mistake ? 'anna.maria' : 'anna.maria+site@example.com';
          else if (el.type === 'tel' || /phone|tel|mobil|handy|rufnummer/.test(hint)) value = me.tel;
          else if (/post ?code|postal|zip|plz|postleitzahl/.test(hint)) value = me.post;
          else if (/city|town|ort|stadt|plaats/.test(hint)) value = me.city;
          else if (/street|address|adress|straße|straat/.test(hint)) value = me.street;
          else if (el.type === 'date') {
            // A Sunday two weeks on: the day a small business is most likely to be closed.
            const day = new Date(Math.max(Date.now() + 14 * 864e5, Date.parse(el.min) || 0));
            day.setUTCDate(day.getUTCDate() + ((7 - day.getUTCDay()) % 7));
            value = day.toISOString().slice(0, 10);
            if (el.max && value > el.max) value = el.max;
          }
          else if (el.type === 'time') value = '10:00';
          else if (el.type === 'number' || el.type === 'range') value = String(Math.max(Number(el.min) || 0, 2));
          else if (el.type === 'url' || /website|web ?site/.test(hint)) value = 'example.com';
          else if (/name/.test(hint)) value = me.name;
          else value = el.tagName === 'TEXTAREA' ? 'Hello, could you help me next week?' : 'Test';
          if (value === undefined) continue;
          const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
          el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur', { bubbles: true }));
          (window.__tryTyped ??= []).push({ s: window.__try.selector(el), v: el.value, n: window.__try.label(el) });
          out.push(`${window.__try.label(el)}: ${el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.type === 'date' ? `${value}, a ${new Date(value).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' })}` : value}`);
        }
        // Choices made of buttons or boxes instead of fields: take the first of each group.
        const groups = new Set();
        for (const el of root?.querySelectorAll('button[type=button], [role=radio], [role=option], div, span, li') ?? []) {
          const plain = !el.matches('button, [role]');
          if (!window.__try.shown(el) || el.disabled || el.closest('label') || groups.has(el.parentElement) || (plain && getComputedStyle(el).cursor !== 'pointer') || el.querySelector('input, button, a')) continue;
          if ([...el.parentElement.children].filter((c) => c.tagName === el.tagName).length < 2) continue;
          groups.add(el.parentElement); el.click(); out.push(`${window.__try.label(el)} (chosen)`);
        }
        return out;
      }, { s: form.selector, people: PEOPLE, mistake: attempt === 'mistake' });
      if (attempt === 'mistake' && !typed.some((t) => t.endsWith(': anna.maria'))) continue;
      await before(page);
      const sentBefore = blocked.length;
      const result = await page.evaluate((s) => {
        const root = document.querySelector(s);
        const button = root?.querySelector('button:not([type=button]):not([type=reset]), input[type=submit]') ?? [...(root?.querySelectorAll('button') ?? [])].at(-1);
        if (!button) return { name: null };
        const wiped = (window.__tryTyped ?? []).filter(({ s: at, v }) => document.querySelector(at)?.value !== v && !document.querySelector(at)?.value).map(({ n }) => n);
        const complaints = [...root.elements].filter((el) => el.willValidate && !root.noValidate && !el.validity.valid).map((el) => `${window.__try.label(el)}: ${el.validationMessage}`);
        button.click();
        return { name: window.__try.label(button), wiped, complaints, off: button.disabled };
      }, form.selector).catch(() => null);
      if (!result?.name) break;
      await page.waitForTimeout(700);
      const moved = page.url().split('#')[0] !== url.split('#')[0];
      const changed = moved ? NONE : await news(page).catch(() => NONE);
      // Some pages answer only by marking a field or moving to it.
      const marked = moved ? null : await page.evaluate((s) => {
        const root = document.querySelector(s);
        const el = root?.querySelector('[aria-invalid=true], .error, .invalid') ?? (root?.contains(document.activeElement) && document.activeElement.matches('input, select, textarea') ? document.activeElement : null);
        return el && window.__try.label(el);
      }, form.selector).catch(() => null);
      const emptied = attempt !== 'mistake' || moved ? [] : await page.evaluate(() => (window.__tryTyped ?? []).filter(({ s, v }) => { const el = document.querySelector(s); return el && window.__try.shown(el) && v && !el.value; }).map(({ n }) => n)).catch(() => []);
      const got = [
        moved ? `the browser went to ${page.url()}` : '',
        result.wiped.length ? `after everything was filled in, these were empty again: ${quote(result.wiped)}` : '',
        result.off ? 'the button stays switched off' : '',
        result.complaints.length ? `the browser says ${quote(result.complaints)}` : '',
        changed.showed.length || changed.hid.length ? `the page ${change(changed)}` : '',
        !moved && marked ? `the page marks "${marked}"` : '',
        emptied.length ? `after that these fields were empty again: ${quote(emptied)}` : '',
        blocked.length > sentBefore ? 'the form tried to send (stopped here, so an error shown after this is ours, not the site’s)' : '',
      ].filter(Boolean).join('; ') || 'nothing happened and nothing was said';
      const silent = attempt === 'correct' && got.startsWith('nothing happened');
      await add({ kind: 'form', ...(result.wiped.length ? { fault: 'form-wiped' } : silent ? { fault: 'form-silent' } : {}), name: result.name, selector: form.selector, did: empty ? `pressed "${result.name}" with the form empty` : attempt === 'mistake' ? `filled in the form but typed the email address wrongly ("anna.maria") and pressed "${result.name}"` : `filled in the form (${typed.join('; ').slice(0, 400)}) and pressed "${result.name}"`, got });
    }
  }
}

/** Controls a mouse can use that Tab never reaches. */
async function walkKeys(page, at, add) {
  const reached = new Set();
  let last = null, toTheEnd = false;
  await page.evaluate(() => { window.__tryKeys = new Set(); document.addEventListener('focusin', (e) => { for (let n = e.target; n; n = n.parentElement) window.__tryKeys.add(n); (e.target.labels ?? []).forEach((l) => window.__tryKeys.add(l)); }, true); document.activeElement?.blur(); });
  for (let i = 0; i < 120 && Date.now() < at; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => { const el = document.activeElement; return !el || el === document.body ? null : window.__try.selector(el); });
    if (!id && i > 3) { toTheEnd = true; break; }
    // A date field has several Tab stops of its own.
    if (id && id !== last && reached.has(id)) { toTheEnd = true; break; }
    last = id;
    if (id) reached.add(id);
  }
  // Stopped by the clock, or focus never moved: what was not reached yet says nothing.
  if (!toTheEnd || !reached.size) return;
  const missed = await page.evaluate(() => {
    const { shown, label, selector } = window.__try;
    const keys = window.__tryKeys;
    // A list or menu keeps one Tab stop and moves through its choices with the arrow keys, sometimes from another element.
    const arrows = (el) => { const box = el.closest('[role=listbox], [role=menu], [role=menubar], [role=tree], [role=grid], [role=radiogroup], [role=tablist], [role=toolbar]'); return !!box && (keys.has(box) || (!!box.id && [...document.querySelectorAll('[aria-controls], [aria-owns]')].some((c) => keys.has(c) && `${c.getAttribute('aria-controls')} ${c.getAttribute('aria-owns')}`.split(/\s+/).includes(box.id)))); };
    return [...document.querySelectorAll('button, a, [role=button], [role=radio], [role=checkbox], [role=option], [role=tab], [onclick], input, select, textarea, label, div, span, li')]
      .filter((el) => shown(el) && getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer' && !keys.has(el) && !el.disabled && !el.closest('[inert], [aria-hidden=true]'))
      // A label belongs to its field; a radio group has one Tab stop for all its choices; a card may hold the real link.
      .filter((el) => !arrows(el) && !(el.tagName === 'LABEL' && el.control && keys.has(el.control)) && !(el.type === 'radio' || el.closest('label')?.control?.type === 'radio') && !keys.has(el.closest('label')?.control) && ![...el.querySelectorAll('*')].some((c) => keys.has(c)) && !(el.getAttribute('role') === 'tab' && [...el.parentElement.children].some((c) => keys.has(c))))
      .slice(0, 6).map((el) => ({ selector: selector(el), name: label(el) }));
  });
  if (missed.length) await add({ kind: 'keyboard', fault: 'mouse-only', name: missed[0].name, selector: missed[0].selector, did: 'went through the page with the Tab key only', got: `never reached ${quote(missed.map((m) => m.name))}, although a mouse can press ${missed.length === 1 ? 'it' : 'them'}` });
}

/** Returns { tried, notRun }. Every step stops when the time is up. */
export async function tryOut({ launch, url, allowLocal = false, only, budgetMs = 40_000, memory }) {
  let end = Date.now() + budgetMs;
  const tried = [];
  const notRun = [];
  let s;
  const add = async (t) => {
    if (tried.length >= 40 || (t.fault && tried.some((o) => o.fault === t.fault && o.got === t.got))) return;
    tried.push(t);
    if (!t.fault) return;
    const image = await s.page.screenshot({ type: 'jpeg', quality: 60, scale: 'css', timeout: 5000 }).catch(() => null);
    if (image) t.image = { ...s.page.viewportSize(), data: image.toString('base64') };
  };
  const part = async (name, width, share, run) => {
    if (Date.now() > end - 3000) { notRun.push({ check: name, reason: end ? 'time budget used up' : 'the page did not open' }); return; }
    const at = Math.min(end, Date.now() + budgetMs * share);
    try {
      s = await openPage({ launch, url, width, height: width < 600 ? SMALL_PHONE : 900, allowLocal, only, memory, limitMs: Math.min(15_000, Math.max(end - Date.now(), 3000)) });
      await s.page.evaluate(helpers);
      await run(s, at);
      if (Date.now() > at) notRun.push({ check: `the rest of: ${name}`, reason: 'time budget used up' });
    } catch (err) {
      // A page that does not open once will not open for the other parts either.
      if (!s) end = 0;
      notRun.push({ check: name, reason: String(err.message).split('\n')[0].slice(0, 160) });
    } finally { await s?.close(); s = undefined; }
  };
  let left;
  await part('opening menus, answers and dialogs', 390, 0.35, async (s, at) => { await openThings(s, at, add, url); left = await s.page.context().storageState(); });
  await part('options and calculators', 390, 0.2, (s, at) => tryOptions(s.page, at, add));
  await part('sending forms', 390, 0.35, (s, at) => sendForms(s.page, at, add, url, s.blocked));
  await part('using only the keyboard', 1440, 0.2, (s, at) => walkKeys(s.page, at, add));
  return { tried, notRun, left };
}

/** Use every reviewed page and keep the results in the snapshot. `atOnce` limits how many browsers run side by side. */
export async function usePages(snapshot, { launch, allowLocal, only, budgetMs = 40_000, totalMs = Infinity, atOnce = 3 }) {
  const [first, ...others] = snapshot.pages;
  if (!first) return;
  // The first page goes alone and the others in groups; every turn gets an equal part of what is left.
  budgetMs = Math.min(budgetMs, totalMs / (1 + Math.ceil(others.length / atOnce)));
  // What the start page remembers, such as a basket, goes along to the other pages.
  const results = [await tryOut({ launch, url: first.url, allowLocal, only, budgetMs })];
  for (let i = 0; i < others.length; i += atOnce) {
    results.push(...await Promise.all(others.slice(i, i + atOnce).map((p) => tryOut({ launch, url: p.url, allowLocal, only, budgetMs, memory: results[0].left }))));
  }
  snapshot.tryout = results.flatMap((r, i) => r.tried.map(({ image, ...t }, n) => {
    if (image) snapshot.shots[`tried-${i}-${n}`] = image;
    return { ...t, page: snapshot.pages[i].url, ...(image ? { shot: `tried-${i}-${n}` } : {}) };
  }));
  results.forEach((r, i) => snapshot.notRun.push(...r.notRun.map((n) => ({ check: `${n.check} on ${snapshot.pages[i].url}`, reason: n.reason }))));
}
