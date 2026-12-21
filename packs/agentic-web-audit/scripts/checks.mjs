import { specFor } from './sources.mjs';

export const LAYERS = [
  {
    id: 'human-craft',
    title: 'Human craft',
    weight: 0.5,
    blurb: 'Design tokens, typography, accessibility and mobile fundamentals in the served page and stylesheets.',
  },
  {
    id: 'agent-readiness',
    title: 'Agent readiness',
    weight: 0.3,
    blurb: 'Machine-readable surfaces an agent can discover and trust: llms.txt, Schema.org, A2A, WebMCP, MCP authorization.',
  },
  {
    id: 'governance',
    title: 'Governance & security',
    weight: 0.2,
    blurb: 'Transport, browser-enforced policy headers and a disclosure channel. The approval surface for agent actions is the MCP authorization metadata in the layer above.',
  },
];

const LIMITATIONS = [
  'Scores come from the served HTML, inline and linked same-origin CSS, and well-known HTTP endpoints fetched at audit time. No headless browser layout pass runs.',
  'Colour contrast, tap-target size, clipping and runtime-injected DOM are not measured in v0. Static scans can miss WebMCP tools registered from external modules.',
  'Each check cites a primary source whose URL is fetched live during the run. A source that does not answer HTTP 200 is shown as UNVERIFIED and its check is reported with that caveat.',
  'Thresholds are Starlight v0 heuristics, not conformance verdicts. WCAG 2.2 conformance requires manual and assistive-technology testing.',
];

// ------------------------------------------------------------------ helpers

const GENERIC_FAMILIES = /\b(sans-serif|serif|monospace|system-ui|cursive|fantasy|ui-sans-serif|ui-serif|ui-monospace)\b/i;

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null;
}

function metaTags(html) {
  return [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
}

function getMeta(html, key) {
  const lower = key.toLowerCase();
  for (const tag of metaTags(html)) {
    const name = (attr(tag, 'name') || attr(tag, 'property') || attr(tag, 'http-equiv') || '').toLowerCase();
    if (name === lower) return attr(tag, 'content') || '';
  }
  return null;
}

function extractJsonLd(html) {
  const blocks = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    blocks.push(m[1].trim());
  }
  return blocks;
}

function collectTypes(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectTypes(item, out);
    return out;
  }
  if (node['@type']) {
    const t = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    for (const x of t) if (typeof x === 'string') out.push(x);
  }
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage']) {
    if (node[key]) collectTypes(node[key], out);
  }
  return out;
}

function sameOriginStylesheets(html, baseUrl) {
  const base = new URL(baseUrl);
  const urls = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (attr(tag, 'rel') || '').toLowerCase();
    const href = attr(tag, 'href');
    if (!href || !rel.split(/\s+/).includes('stylesheet')) continue;
    try {
      const resolved = new URL(href, base);
      if (resolved.origin === base.origin && urls.length < 6 && !urls.includes(resolved.href)) urls.push(resolved.href);
    } catch {
      // ignore malformed href
    }
  }
  return urls;
}

function parseHeaderGroups(robots) {
  const groups = [];
  let current = null;
  for (const rawLine of robots.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      current = { agents: [value.toLowerCase()], disallow: [], allow: [] };
      groups.push(current);
    } else if (current && key === 'disallow') {
      current.disallow.push(value);
    } else if (current && key === 'allow') {
      current.allow.push(value);
    }
  }
  return groups;
}

function isLoopback(hostname) {
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost');
}

function snippet(text, max = 180) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

// ------------------------------------------------------------------ context

export async function buildContext({ url, fetchImpl = globalThis.fetch, timeoutMs = 15000 }) {
  const signal = () => AbortSignal.timeout(timeoutMs);
  const get = async (target) => {
    try {
      const res = await fetchImpl(target, {
        redirect: 'follow',
        signal: signal(),
        headers: {
          'user-agent': 'StarlightAgenticWebAudit/0.1 (+https://github.com/frankxai/claude-skills-library)',
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      const body = await res.text();
      const headers = {};
      res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
      return { url: target, finalUrl: res.url || target, status: res.status, ok: res.ok, headers, body, error: null };
    } catch (err) {
      return { url: target, finalUrl: target, status: 0, ok: false, headers: {}, body: '', error: err?.message || String(err) };
    }
  };

  const home = await get(url);
  const origin = home.finalUrl ? new URL(home.finalUrl).origin : new URL(url).origin;
  const wellKnown = (path) => new URL(path, origin).href;
  const [llms, robots, agentCard, oauthMeta, securityTxt] = await Promise.all([
    get(wellKnown('/llms.txt')),
    get(wellKnown('/robots.txt')),
    get(wellKnown('/.well-known/agent-card.json')),
    get(wellKnown('/.well-known/oauth-protected-resource')),
    get(wellKnown('/.well-known/security.txt')),
  ]);

  const html = home.body || '';
  const inlineStyles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const styleAttrs = [...html.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2] ?? '').join(';');
  const linkedCss = [];
  for (const href of sameOriginStylesheets(html, home.finalUrl || url)) {
    const sheet = await get(href);
    if (sheet.ok && sheet.body.length <= 500_000) linkedCss.push(sheet.body);
  }
  const css = [inlineStyles, ...linkedCss].join('\n');
  const cssCorpus = `${css}\n${styleAttrs}`;

  return { home, html, css, cssCorpus, linkedCssCount: linkedCss.length, artifacts: { llms, robots, agentCard, oauthMeta, securityTxt }, origin };
}

// ------------------------------------------------------------------ checks

function check(id, layer, weight, title, status, evidence, remediation, sourceId, extra = {}) {
  const value = status === 'pass' ? 1 : status === 'warn' ? 0.5 : 0;
  return {
    id,
    layer,
    weight,
    title,
    status,
    value,
    evidence: (Array.isArray(evidence) ? evidence : [evidence]).filter(Boolean),
    spec: specFor(sourceId),
    remediation,
    ...extra,
  };
}

export function runChecks(ctx, { mcpUrl = null, mcpProbe = null } = {}) {
  const { home, html, css, cssCorpus, artifacts } = ctx;
  const checks = [];

  // ---------- human craft ----------
  {
    const props = new Set([...cssCorpus.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((m) => m[1]));
    const uses = [...cssCorpus.matchAll(/var\(\s*--[a-zA-Z0-9_-]+/g)].length;
    const status = props.size >= 5 && uses >= 3 ? 'pass' : props.size >= 1 ? 'warn' : 'fail';
    checks.push(check(
      'hc-tokens', 'human-craft', 10, 'Design tokens declared as CSS custom properties', status,
      [`${props.size} custom propert${props.size === 1 ? 'y' : 'ies'} declared; ${uses} var() reference${uses === 1 ? '' : 's'}.`,
        props.size ? `examples: ${[...props].slice(0, 6).join(', ')}` : 'no --token declarations in inline or linked same-origin CSS'],
      'Declare colour, spacing, radius and type tokens once on :root and consume them through var().',
      'css-variables',
    ));
  }
  {
    // @font-face rules declare a face name for src loading, not an element font stack.
    const fontCss = cssCorpus.replace(/@font-face\s*\{[^}]*\}/gi, '');
    const families = [...fontCss.matchAll(/font-family\s*:\s*([^;}{]+)/gi)].map((m) => m[1].trim());
    const resolved = families.map((f) => {
      const ref = f.match(/var\(\s*(--[a-zA-Z0-9_-]+)/);
      if (!ref) return f;
      const def = cssCorpus.match(new RegExp(`${ref[1]}\\s*:\\s*([^;}{]+)`));
      return def ? `${f} ${def[1]}` : f;
    });
    const generic = resolved.filter((f) => GENERIC_FAMILIES.test(f));
    const fallbackFace = resolved.filter((f) => /\bfallback\b/i.test(f));
    const status = families.length === 0 ? 'fail' : generic.length > 0 || fallbackFace.length > 0 ? 'pass' : 'warn';
    checks.push(check(
      'hc-typography', 'human-craft', 10, 'Typography stack declares a fallback face', status,
      [`${families.length} font-family declaration${families.length === 1 ? '' : 's'}; ${generic.length} include a generic family${fallbackFace.length ? `, ${fallbackFace.length} use a generated fallback face` : ''}.`,
        families[0] ? `sample: ${snippet(families[0], 120)}` : 'no font-family declared'],
      'Set font-family with a generic fallback (system-ui, sans-serif, serif or monospace) so text renders before webfonts load.',
      'css-fonts-4',
    ));
  }
  {
    const hs = [...html.matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1]));
    const h1 = hs.filter((n) => n === 1).length;
    const h2 = hs.filter((n) => n === 2).length;
    let status = 'pass';
    if (h1 === 0) status = 'fail';
    else if (h1 > 1 || h2 === 0) status = 'warn';
    checks.push(check(
      'hc-headings', 'human-craft', 8, 'Heading hierarchy has one h1 and a second level', status,
      [`h1: ${h1}, h2: ${h2}, total headings: ${hs.length}.`],
      h1 === 0 ? 'Add one h1 that names the page topic and structure sections with h2.' : 'Keep a single h1 and section the page with h2 headings.',
      'wcag22',
    ));
  }
  {
    const lang = html.match(/<html\b[^>]*\blang\s*=\s*["']?([^"'\s>]+)/i)?.[1] || '';
    checks.push(check(
      'hc-lang', 'human-craft', 8, 'Document language is declared', lang ? 'pass' : 'fail',
      [lang ? `<html lang="${lang}">` : '<html> has no lang attribute'],
      'Set lang on <html> to the page language (for example lang="en").',
      'wcag22',
    ));
  }
  {
    const title = (html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
    const status = title.length === 0 ? 'fail' : title.length < 3 || title.length > 70 ? 'warn' : 'pass';
    checks.push(check(
      'hc-title', 'human-craft', 6, 'Page has a descriptive title', status,
      [title ? `title (${title.length} chars): ${snippet(title, 120)}` : 'no <title> element'],
      'Give the page a unique title that names the page and the brand, within roughly 3–70 characters.',
      'wcag22',
    ));
  }
  {
    const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
    const missing = imgs.filter((tag) => attr(tag, 'alt') === null);
    const status = missing.length === 0 ? 'pass' : 'fail';
    checks.push(check(
      'hc-img-alt', 'human-craft', 10, 'Every image carries an alt attribute', status,
      [imgs.length === 0 ? 'no <img> elements in the initial HTML' : `${imgs.length} image${imgs.length === 1 ? '' : 's'}; ${missing.length} missing alt.`,
        missing.length ? `missing: ${snippet(missing[0], 140)}` : null],
      'Add alt text to informative images and alt="" to decorative ones.',
      'wcag22',
    ));
  }
  {
    const inputs = [...html.matchAll(/<input\b[^>]*>/gi)].map((m) => m[0])
      .filter((tag) => !['hidden', 'submit', 'button', 'reset', 'image'].includes((attr(tag, 'type') || 'text').toLowerCase()));
    const labelFor = new Set([...html.matchAll(/<label\b[^>]*\bfor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)].map((m) => m[1] ?? m[2] ?? m[3]));
    const unlabeled = inputs.filter((tag) => {
      if ((attr(tag, 'aria-hidden') || '').toLowerCase() === 'true') return false;
      if (attr(tag, 'aria-label') || attr(tag, 'aria-labelledby') || attr(tag, 'title')) return false;
      const id = attr(tag, 'id');
      return !(id && labelFor.has(id));
    });
    checks.push(check(
      'hc-form-labels', 'human-craft', 8, 'Form controls have programmatic labels', inputs.length === 0 ? 'pass' : unlabeled.length === 0 ? 'pass' : 'fail',
      [inputs.length === 0 ? 'no text-entry controls in the initial HTML' : `${inputs.length} control${inputs.length === 1 ? '' : 's'}; ${unlabeled.length} without a label, aria-label, aria-labelledby or title.`,
        unlabeled.length ? `unlabeled: ${snippet(unlabeled[0], 140)}` : null],
      'Associate each control with a <label for> or an accessible name.',
      'wcag22',
      { caveat: 'Wrapping <label> elements are counted only when they appear in the initial HTML; this static check looks at the control tag.' },
    ));
  }
  {
    const hasFocus = /:focus(-visible)?\b/.test(cssCorpus);
    checks.push(check(
      'hc-focus-visible', 'human-craft', 6, 'Keyboard focus styles are declared', hasFocus ? 'pass' : 'fail',
      [hasFocus ? 'CSS declares :focus-visible or :focus styling' : 'no :focus or :focus-visible selector in inline or linked same-origin CSS'],
      'Add a visible :focus-visible outline and never remove the outline without a replacement.',
      'selectors-4',
      { caveat: 'Related WCAG 2.2 success criteria: 2.4.7 Focus Visible and 2.4.11 Focus Not Obscured.' },
    ));
  }
  {
    const hasMotion = /@keyframes\b|\banimation\s*:|\btransition\s*:/i.test(cssCorpus);
    const hasReduced = /prefers-reduced-motion/i.test(cssCorpus);
    const status = hasMotion && !hasReduced ? 'fail' : 'pass';
    checks.push(check(
      'hc-reduced-motion', 'human-craft', 6, 'Reduced-motion preference is respected', status,
      [hasMotion ? `motion CSS detected; prefers-reduced-motion ${hasReduced ? 'present' : 'absent'}` : 'no animation or transition rules detected in served CSS (preference check not applicable)'],
      'Wrap non-essential animation in @media (prefers-reduced-motion: no-preference) or remove it under reduce.',
      'mediaqueries-5',
    ));
  }
  {
    const viewport = getMeta(html, 'viewport');
    let status = 'fail';
    if (viewport && /width\s*=\s*device-width/i.test(viewport)) status = /initial-scale\s*=\s*1/i.test(viewport) ? 'pass' : 'warn';
    checks.push(check(
      'hc-mobile-viewport', 'human-craft', 8, 'Mobile viewport is declared', status,
      [viewport === null ? 'no <meta name="viewport"> tag' : `<meta name="viewport" content="${snippet(viewport, 120)}">`],
      'Use <meta name="viewport" content="width=device-width, initial-scale=1">.',
      'mdn-viewport',
    ));
  }
  {
    const mediaRules = [...cssCorpus.matchAll(/@media\b/gi)].length;
    checks.push(check(
      'hc-responsive', 'human-craft', 6, 'Stylesheets adapt with media queries', mediaRules > 0 ? 'pass' : 'fail',
      [mediaRules === 0 ? 'no @media rules in inline or linked same-origin CSS' : `${mediaRules} @media rule${mediaRules === 1 ? '' : 's'} detected.`],
      'Add responsive rules with min-width or max-width breakpoints for narrow viewports.',
      'mediaqueries-5',
    ));
  }

  // ---------- agent readiness ----------
  {
    const r = artifacts.llms;
    const body = r.body || '';
    const hasHeading = /(^|\n)#\s+\S/.test(body);
    const hasLink = /https?:\/\/|\[[^\]]+\]\([^)]+\)/.test(body);
    let status = 'fail';
    if (r.ok && hasHeading && hasLink && body.trim().length >= 40) status = 'pass';
    else if (r.ok && body.trim().length >= 20) status = 'warn';
    checks.push(check(
      'ar-llms-txt', 'agent-readiness', 14, 'llms.txt is published at the site root', status,
      [`GET /llms.txt → HTTP ${r.status}${r.error ? ` (${r.error})` : ''}, ${body.trim().length} bytes.`,
        r.ok ? `heading: ${hasHeading ? 'yes' : 'no'}, links: ${hasLink ? 'yes' : 'no'}, sample: ${snippet(body, 140)}` : null],
      'Publish /llms.txt with an H1 site name, a short summary and markdown links to the key pages.',
      'llmstxt',
      { caveat: 'llms.txt is a community proposal, not an IETF or W3C standard.' },
    ));
  }
  {
    const blocks = extractJsonLd(html);
    let valid = 0;
    let schemaValid = 0;
    const types = [];
    const errors = [];
    for (const raw of blocks) {
      try {
        const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
        valid += 1;
        const graph = Array.isArray(parsed) ? parsed : [parsed];
        const hasSchemaContext = graph.some((node) => typeof node?.['@context'] === 'string' && node['@context'].includes('schema.org'));
        const foundTypes = collectTypes(parsed);
        if (hasSchemaContext && foundTypes.length > 0) schemaValid += 1;
        types.push(...foundTypes);
      } catch (err) {
        errors.push(err.message);
      }
    }
    const status = schemaValid > 0 ? 'pass' : blocks.length > 0 ? 'warn' : 'fail';
    checks.push(check(
      'ar-structured-data', 'agent-readiness', 16, 'Schema.org JSON-LD describes the page', status,
      [blocks.length === 0 ? 'no <script type="application/ld+json"> blocks' : `${blocks.length} JSON-LD block${blocks.length === 1 ? '' : 's'}; ${valid} parseable; ${schemaValid} with schema.org @context and @type.`,
        types.length ? `types: ${[...new Set(types)].slice(0, 10).join(', ')}` : null,
        errors.length ? `parse error: ${snippet(errors[0], 120)}` : null],
      'Embed valid JSON-LD with @context https://schema.org and the types that describe the page (Organization, WebSite, WebPage, Article, Product or Service).',
      'google-structured-data',
      { secondarySpec: specFor('schema-org') },
    ));
  }
  {
    const r = artifacts.robots;
    const body = r.body || '';
    const groups = parseHeaderGroups(body);
    const blanket = groups.some((g) => g.agents.includes('*') && g.disallow.some((d) => d === '/'));
    const hasSitemap = /^\s*sitemap\s*:/im.test(body);
    let status = 'fail';
    if (r.ok && groups.length > 0 && !blanket) status = hasSitemap ? 'pass' : 'warn';
    else if (r.ok && groups.length > 0 && blanket) status = 'warn';
    checks.push(check(
      'ar-robots', 'agent-readiness', 12, 'robots.txt is valid and does not blanket-block crawlers', status,
      [`GET /robots.txt → HTTP ${r.status}, ${groups.length} user-agent group${groups.length === 1 ? '' : 's'}, sitemap: ${hasSitemap ? 'declared' : 'absent'}.`,
        blanket ? 'User-agent: * is paired with Disallow: /' : null],
      'Serve a robots.txt with explicit user-agent groups and a Sitemap line; never pair User-agent: * with Disallow: / unless the site is private.',
      'rfc9309',
    ));
  }
  {
    const r = artifacts.agentCard;
    let parsed = null;
    let error = null;
    if (r.ok) {
      try { parsed = JSON.parse(r.body); } catch (err) { error = err.message; }
    }
    const hasFields = parsed && typeof parsed === 'object' && parsed.name && (parsed.skills || parsed.url || parsed.description);
    const status = r.ok && hasFields ? 'pass' : r.ok ? 'warn' : 'fail';
    checks.push(check(
      'ar-a2a-card', 'agent-readiness', 14, 'A2A Agent Card is discoverable at the well-known URI', status,
      [`GET /.well-known/agent-card.json → HTTP ${r.status}${r.error ? ` (${r.error})` : ''}.`,
        parsed && typeof parsed === 'object' ? `name: ${snippet(parsed.name, 80)}, version: ${snippet(parsed.version || 'n/a', 20)}, skills: ${Array.isArray(parsed.skills) ? parsed.skills.length : 0}` : null,
        error ? `invalid JSON: ${snippet(error, 100)}` : null],
      'Publish /.well-known/agent-card.json following the A2A 1.0.0 schema with name, description, url, version and skills.',
      'a2a',
    ));
  }
  {
    const hasApi = /modelContext/i.test(html);
    checks.push(check(
      'ar-webmcp', 'agent-readiness', 10, 'WebMCP surface is referenced in the served HTML', hasApi ? 'pass' : 'fail',
      [hasApi ? 'modelContext API reference found in the served HTML' : 'no modelContext reference in the served HTML or inline scripts'],
      'Register in-page tools with navigator.modelContext and expose a human-readable description for each tool.',
      'webmcp',
      { caveat: 'Static scan only. A WebMCP registration loaded from an external module is not visible in the initial HTML and will read as absent.' },
    ));
  }
  {
    const r = artifacts.oauthMeta;
    let parsed = null;
    let error = null;
    if (r.ok) {
      try { parsed = JSON.parse(r.body); } catch (err) { error = err.message; }
    }
    const hasFields = parsed && typeof parsed === 'object' && (parsed.resource || Array.isArray(parsed.authorization_servers) || parsed.bearer_methods_supported);
    const status = r.ok && hasFields ? 'pass' : r.ok ? 'warn' : 'fail';
    checks.push(check(
      'ar-mcp-auth', 'agent-readiness', 14, 'Protected-resource metadata declares the agent authorization surface', status,
      [`GET /.well-known/oauth-protected-resource → HTTP ${r.status}${r.error ? ` (${r.error})` : ''}.`,
        parsed && typeof parsed === 'object' ? `resource: ${snippet(parsed.resource || 'n/a', 60)}, authorization_servers: ${Array.isArray(parsed.authorization_servers) ? parsed.authorization_servers.length : 0}` : null,
        error ? `invalid JSON: ${snippet(error, 100)}` : null],
      'If the site or its MCP endpoint requires authorization, publish RFC 9728 protected-resource metadata and answer unauthenticated MCP requests with WWW-Authenticate pointing at it.',
      'rfc9728',
      { secondarySpec: specFor('mcp-authorization') },
    ));
  }
  if (mcpUrl) {
    const probe = mcpProbe || { status: 0, error: 'not probed' };
    const challenge = probe.wwwAuthenticate || '';
    const ok = (probe.status === 200 && probe.jsonRpcResult) || (probe.status === 401 && /bearer/i.test(challenge));
    checks.push(check(
      'ar-mcp-endpoint', 'agent-readiness', 10, 'Declared MCP endpoint answers initialize or requires auth', ok ? 'pass' : probe.status ? 'warn' : 'fail',
      [`POST ${mcpUrl} initialize → HTTP ${probe.status}${probe.error ? ` (${probe.error})` : ''}.`,
        challenge ? `WWW-Authenticate: ${snippet(challenge, 140)}` : null,
        probe.jsonRpcResult ? `JSON-RPC result keys: ${Object.keys(probe.jsonRpcResult).slice(0, 6).join(', ')}` : null],
      'Expose a Streamable HTTP MCP endpoint that completes initialize, or answers 401 with a Bearer challenge referencing protected-resource metadata.',
      'mcp-authorization',
    ));
  }

  // ---------- governance & security ----------
  {
    const finalUrl = home.finalUrl || '';
    let host = '';
    try { host = new URL(finalUrl).hostname; } catch { /* ignore */ }
    const isHttps = finalUrl.startsWith('https://');
    const loopback = host ? isLoopback(host) : false;
    checks.push(check(
      'gv-https', 'governance', 14, 'Site is served over HTTPS (or a trustworthy loopback origin)', isHttps || loopback ? 'pass' : 'fail',
      [finalUrl ? `final URL: ${finalUrl}` : 'request failed before a final URL was recorded',
        loopback && !isHttps ? 'loopback origin is treated as potentially trustworthy by the Secure Contexts spec' : null],
      'Serve production pages over HTTPS with a valid certificate and redirect HTTP to HTTPS.',
      'secure-contexts',
    ));
  }
  {
    const hsts = home.headers['strict-transport-security'] || '';
    const maxAge = Number(hsts.match(/max-age\s*=\s*(\d+)/i)?.[1] ?? -1);
    const status = maxAge >= 1 ? 'pass' : hsts ? 'warn' : 'fail';
    checks.push(check(
      'gv-hsts', 'governance', 12, 'Strict-Transport-Security header is set', status,
      [hsts ? `strict-transport-security: ${snippet(hsts, 140)}` : 'strict-transport-security header absent'],
      'Send Strict-Transport-Security with a positive max-age on HTTPS responses.',
      'rfc6797',
    ));
  }
  {
    const header = home.headers['content-security-policy'] || '';
    const metaCsp = getMeta(html, 'content-security-policy');
    const present = header || metaCsp;
    checks.push(check(
      'gv-csp', 'governance', 14, 'Content-Security-Policy restricts script execution', present ? 'pass' : 'fail',
      [header ? `content-security-policy: ${snippet(header, 160)}` : metaCsp ? `meta http-equiv content-security-policy: ${snippet(metaCsp, 160)}` : 'no CSP header or meta policy'],
      'Send a Content-Security-Policy header with explicit script-src, object-src and base-uri directives.',
      'csp3',
    ));
  }
  {
    const pp = home.headers['permissions-policy'] || '';
    checks.push(check(
      'gv-permissions-policy', 'governance', 10, 'Permissions-Policy limits powerful browser features', pp ? 'pass' : 'fail',
      [pp ? `permissions-policy: ${snippet(pp, 160)}` : 'permissions-policy header absent'],
      'Send a Permissions-Policy header that disables camera, microphone and geolocation where the page does not need them.',
      'permissions-policy',
    ));
  }
  {
    const r = artifacts.securityTxt;
    const body = r.body || '';
    const hasContact = /^\s*contact\s*:/im.test(body);
    const status = r.ok && hasContact ? 'pass' : r.ok ? 'warn' : 'fail';
    checks.push(check(
      'gv-security-txt', 'governance', 12, 'security.txt publishes a vulnerability disclosure contact', status,
      [`GET /.well-known/security.txt → HTTP ${r.status}${r.error ? ` (${r.error})` : ''}.`,
        r.ok ? `Contact field: ${hasContact ? 'present' : 'absent'}` : null],
      'Publish /.well-known/security.txt with a Contact field and an Expires date.',
      'rfc9116',
    ));
  }

  // keep a stable input list for deterministic ordering tests
  void css;
  return checks;
}

// ------------------------------------------------------------------ scoring

export function gradeFor(score) {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function scoreChecks(checks, layers = LAYERS) {
  const byLayer = layers.map((layer) => {
    const own = checks.filter((c) => c.layer === layer.id);
    const totalWeight = own.reduce((sum, c) => sum + c.weight, 0);
    const earned = own.reduce((sum, c) => sum + c.value * c.weight, 0);
    const score = totalWeight ? Math.round((earned / totalWeight) * 100) : 0;
    return {
      id: layer.id,
      title: layer.title,
      blurb: layer.blurb,
      weight: layer.weight,
      score,
      grade: gradeFor(score),
      counts: {
        pass: own.filter((c) => c.status === 'pass').length,
        warn: own.filter((c) => c.status === 'warn').length,
        fail: own.filter((c) => c.status === 'fail').length,
      },
      checks: own.length,
    };
  });
  const overallScore = Math.round(byLayer.reduce((sum, l) => sum + l.score * l.weight, 0));
  return {
    layers: byLayer,
    overall: { score: overallScore, grade: gradeFor(overallScore) },
  };
}

export function buildResult({ target, checks, sourceStatuses, generatedAt = new Date().toISOString(), mcpUrl = null }) {
  const scoring = scoreChecks(checks);
  return {
    schema: 'starlight.agentic-web-audit.v0',
    author: 'Starlight Agentic Web Readiness Audit v0',
    harness: 'OpenCode',
    generatedAt,
    target: {
      inputUrl: target.inputUrl,
      finalUrl: target.finalUrl,
      status: target.status,
      error: target.error || null,
    },
    mcpUrl,
    overall: scoring.overall,
    layers: scoring.layers,
    checks,
    sources: sourceStatuses,
    limitations: LIMITATIONS,
  };
}
