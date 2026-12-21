import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

import { SOURCES, specFor } from '../scripts/sources.mjs';
import { buildContext, runChecks, buildResult, scoreChecks, gradeFor, LAYERS } from '../scripts/checks.mjs';
import { renderReport, escapeHtml } from '../scripts/report.mjs';
import { parseArgs, probeMcp } from '../scripts/audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'scripts', 'audit.mjs');

// ------------------------------------------------------------- fixtures

async function withServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const GOOD_CSS = `
:root {
  --color-bg: #ffffff;
  --color-ink: #111111;
  --color-accent: #1e4bc8;
  --space-1: 4px;
  --space-2: 8px;
  --radius: 12px;
  --font-sans: system-ui, sans-serif;
}
body { background: var(--color-bg); color: var(--color-ink); font-family: var(--font-sans); margin: var(--space-2); }
a { color: var(--color-accent); border-radius: var(--radius); }
a:focus-visible { outline: 3px solid var(--color-accent); }
.card { transition: transform 120ms ease; }
@media (prefers-reduced-motion: reduce) { .card { transition: none; } }
@media (min-width: 720px) { .card { padding: var(--space-1); } }
`;

function goodHandler(origin) {
  return (req, res) => {
    const base = {
      'strict-transport-security': 'max-age=31536000; includeSubDomains',
      'content-security-policy': "default-src 'self'",
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    };
    if (req.url === '/') {
      res.writeHead(200, { ...base, 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Starlight fixture — agentic web audit test</title>
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Starlight Fixture","url":"${origin}"}</script>
</head>
<body>
<main>
  <h1>Agentic web fixture</h1>
  <h2>Human craft</h2>
  <p><img src="/logo.svg" alt="Starlight fixture logo"></p>
  <form><label for="email">Email</label><input id="email" type="email" name="email"></form>
  <h2>Agent surfaces</h2>
</main>
<script>navigator.modelContext && navigator.modelContext.provideContext({ tools: [] });</script>
</body>
</html>`);
      return;
    }
    if (req.url === '/styles.css') {
      res.writeHead(200, { ...base, 'content-type': 'text/css' });
      res.end(GOOD_CSS);
      return;
    }
    if (req.url === '/llms.txt') {
      res.writeHead(200, { ...base, 'content-type': 'text/markdown' });
      res.end(`# Starlight Fixture\n\n> A test surface for the agentic web audit.\n\n- [Home](${origin}/)\n- [About](${origin}/about)\n`);
      return;
    }
    if (req.url === '/robots.txt') {
      res.writeHead(200, { ...base, 'content-type': 'text/plain' });
      res.end(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
      return;
    }
    if (req.url === '/.well-known/agent-card.json') {
      res.writeHead(200, { ...base, 'content-type': 'application/json' });
      res.end(JSON.stringify({
        name: 'Starlight Fixture',
        description: 'Audit test agent',
        version: '1.0.0',
        capabilities: {},
        defaultInputModes: ['text/plain'],
        defaultOutputModes: ['text/plain'],
        supportedInterfaces: [{ url: `${origin}/a2a`, protocolBinding: 'JSONRPC', protocolVersion: '1.0.0' }],
        skills: [{ id: 'audit', name: 'Audit', description: 'Audits a page', tags: ['audit'] }],
      }));
      return;
    }
    if (req.url === '/.well-known/oauth-protected-resource') {
      res.writeHead(200, { ...base, 'content-type': 'application/json' });
      res.end(JSON.stringify({ resource: origin, authorization_servers: [`${origin}/auth`], bearer_methods_supported: ['header'] }));
      return;
    }
    if (req.url === '/.well-known/security.txt') {
      res.writeHead(200, { ...base, 'content-type': 'text/plain' });
      res.end('Contact: mailto:security@example.invalid\nExpires: 2027-12-31T00:00:00Z\n');
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  };
}

function badHandler(_req, res) {
  if (_req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><title><script>alert(1)</script></title></head>
<body><h1>One</h1><h1>Two</h1><img src="/missing.png"><input id="name" type="text"><p>${'x'.repeat(10)}</p></body></html>`);
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('not found');
}

const ALL_SOURCES_UNVERIFIED = () => SOURCES.map((s) => ({ ...s, status: 404, verified: false, checkedAt: '2026-12-21T00:00:00.000Z', error: null }));

// ------------------------------------------------------------- unit tests

test('source registry is well-formed and every spec lookup resolves', () => {
  assert.equal(SOURCES.length, 20);
  const ids = new Set();
  for (const s of SOURCES) {
    assert.match(s.id, /^[a-z0-9-]+$/);
    assert.equal(ids.has(s.id), false, `duplicate source id ${s.id}`);
    ids.add(s.id);
    assert.match(s.url, /^https:\/\//, `${s.id} must be https`);
    assert.ok(s.title.length > 0 && s.publisher.length > 0 && s.status.length > 0);
    assert.deepEqual(specFor(s.id).url, s.url);
  }
  assert.throws(() => specFor('does-not-exist'), /Unknown source/);
});

test('parseArgs validates flags and rejects unknown options', () => {
  const o = parseArgs(['https://frankx.ai', '--json', 'a.json', '--html', 'r.html', '--fail-under', '70', '--no-source-check']);
  assert.equal(o.url, 'https://frankx.ai');
  assert.equal(o.json, 'a.json');
  assert.equal(o.html, 'r.html');
  assert.equal(o.failUnder, 70);
  assert.equal(o.sourceCheck, false);
  assert.throws(() => parseArgs(['https://frankx.ai', '--bogus']), /Unknown option/);
  assert.throws(() => parseArgs(['https://frankx.ai', '--timeout', '10']), /--timeout/);
  assert.throws(() => parseArgs(['https://frankx.ai', '--fail-under', '101']), /--fail-under/);
});

test('gradeFor maps the documented bands', () => {
  assert.equal(gradeFor(95), 'A+');
  assert.equal(gradeFor(90), 'A');
  assert.equal(gradeFor(80), 'B');
  assert.equal(gradeFor(70), 'C');
  assert.equal(gradeFor(60), 'D');
  assert.equal(gradeFor(59), 'F');
});

test('scoreChecks weights layers and ignores nothing silently', () => {
  const checks = [
    { layer: 'human-craft', weight: 10, value: 1, status: 'pass' },
    { layer: 'human-craft', weight: 10, value: 0, status: 'fail' },
    { layer: 'agent-readiness', weight: 10, value: 0.5, status: 'warn' },
    { layer: 'governance', weight: 10, value: 1, status: 'pass' },
  ];
  const s = scoreChecks(checks, LAYERS);
  assert.equal(s.layers.find((l) => l.id === 'human-craft').score, 50);
  assert.equal(s.layers.find((l) => l.id === 'agent-readiness').score, 50);
  assert.equal(s.layers.find((l) => l.id === 'governance').score, 100);
  assert.equal(s.overall.score, Math.round(50 * 0.5 + 50 * 0.3 + 100 * 0.2));
});

test('good fixture (real origin) scores high with all layers', async () => {
  const server = await withServer((req, res) => goodHandler(server.origin)(req, res));
  try {
    const ctx = await buildContext({ url: `${server.origin}/`, timeoutMs: 5000 });
    const checks = runChecks(ctx);
    const result = buildResult({
      target: { inputUrl: `${server.origin}/`, finalUrl: ctx.home.finalUrl, status: ctx.home.status },
      checks,
      sourceStatuses: ALL_SOURCES_UNVERIFIED(),
      generatedAt: '2026-12-21T00:00:00.000Z',
    });
    const specIds = new Set();
  for (const c of checks) {
      assert.ok(SOURCES.some((s) => s.id === c.spec.id), `${c.id} cites unregistered source ${c.spec.id}`);
      assert.match(c.spec.url, /^https:\/\//);
      assert.ok(c.evidence.length > 0, `${c.id} has no evidence`);
      assert.ok(c.remediation.length > 0, `${c.id} has no remediation`);
      specIds.add(c.spec.id);
      if (c.secondarySpec) specIds.add(c.secondarySpec.id);
    }
    assert.deepEqual(SOURCES.map((s) => s.id).filter((id) => !specIds.has(id)), [], 'every registry source must be cited by at least one check');
    const failing = checks.filter((c) => c.status === 'fail');
    assert.deepEqual(failing.map((c) => c.id), [], `unexpected failures: ${failing.map((c) => `${c.id}: ${c.evidence.join(' | ')}`).join('; ')}`);
    assert.equal(checks.filter((c) => c.status === 'warn').length, 0);
    assert.equal(result.overall.score, 100);
    assert.equal(result.overall.grade, 'A+');
    assert.equal(result.layers.length, 3);
  } finally {
    await server.close();
  }
});

test('bad fixture fails the right human-craft and agent-readiness checks', async () => {
  const server = await withServer(badHandler);
  try {
    const ctx = await buildContext({ url: `${server.origin}/`, timeoutMs: 5000 });
    const checks = runChecks(ctx);
    const status = (id) => checks.find((c) => c.id === id).status;
    assert.equal(status('hc-tokens'), 'fail');
    assert.equal(status('hc-typography'), 'fail');
    assert.equal(status('hc-headings'), 'warn');
    assert.equal(status('hc-lang'), 'fail');
    assert.equal(status('hc-img-alt'), 'fail');
    assert.equal(status('hc-form-labels'), 'fail');
    assert.equal(status('hc-focus-visible'), 'fail');
    assert.equal(status('hc-mobile-viewport'), 'fail');
    assert.equal(status('hc-responsive'), 'fail');
    assert.equal(status('ar-llms-txt'), 'fail');
    assert.equal(status('ar-structured-data'), 'fail');
    assert.equal(status('ar-robots'), 'fail');
    assert.equal(status('ar-a2a-card'), 'fail');
    assert.equal(status('ar-webmcp'), 'fail');
    assert.equal(status('ar-mcp-auth'), 'fail');
    assert.equal(status('gv-hsts'), 'fail');
    assert.equal(status('gv-csp'), 'fail');
    assert.equal(status('gv-permissions-policy'), 'fail');
    assert.equal(status('gv-security-txt'), 'fail');
    // loopback is a trustworthy origin under Secure Contexts, so HTTPS check passes on localhost
    assert.equal(status('gv-https'), 'pass');
    const result = buildResult({
      target: { inputUrl: `${server.origin}/`, finalUrl: ctx.home.finalUrl, status: ctx.home.status },
      checks, sourceStatuses: ALL_SOURCES_UNVERIFIED(),
    });
    assert.ok(result.overall.score < 30, `expected low score, got ${result.overall.score}`);
  } finally {
    await server.close();
  }
});

test('remote http target fails gv-https', async () => {
  const checks = runChecks({
    home: { finalUrl: 'http://example.com/', status: 200, headers: {} },
    html: '<html lang="en"></html>', css: '', cssCorpus: '', linkedCssCount: 0,
    artifacts: {
      llms: { status: 404, ok: false, body: '' },
      robots: { status: 404, ok: false, body: '' },
      agentCard: { status: 404, ok: false, body: '' },
      oauthMeta: { status: 404, ok: false, body: '' },
      securityTxt: { status: 404, ok: false, body: '' },
    },
  });
  assert.equal(checks.find((c) => c.id === 'gv-https').status, 'fail');
});

test('MCP endpoint probe passes on initialize result and on 401 bearer challenge', async () => {
  let mode = 'ok';
  const server = await withServer((req, res) => {
    if (req.url === '/mcp') {
      if (mode === 'ok') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'fixture' } } }));
      } else {
        res.writeHead(401, { 'www-authenticate': 'Bearer resource_metadata="http://127.0.0.1/.well-known/oauth-protected-resource"' });
        res.end('unauthorized');
      }
      return;
    }
    if (req.url === '/sse') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-06-18"}}\n\n');
      return;
    }
    res.writeHead(404); res.end();
  });
  try {
    const ok = await probeMcp(`${server.origin}/mcp`, { timeoutMs: 3000 });
    assert.equal(ok.status, 200);
    assert.ok(ok.jsonRpcResult);
    mode = 'auth';
    const auth = await probeMcp(`${server.origin}/mcp`, { timeoutMs: 3000 });
    assert.equal(auth.status, 401);
    assert.match(auth.wwwAuthenticate, /Bearer/i);
    const sse = await probeMcp(`${server.origin}/sse`, { timeoutMs: 3000 });
    assert.ok(sse.jsonRpcResult, `SSE parse failed: ${sse.error}`);
    const dead = await probeMcp('http://127.0.0.1:1/mcp', { timeoutMs: 800 });
    assert.equal(dead.status, 0);
  } finally {
    await server.close();
  }
});

test('rendered report escapes evidence, lists sources and marks unverified ones', async () => {
  const server = await withServer(badHandler);
  try {
    const ctx = await buildContext({ url: `${server.origin}/`, timeoutMs: 5000 });
    const checks = runChecks(ctx);
    const result = buildResult({
      target: { inputUrl: `${server.origin}/`, finalUrl: ctx.home.finalUrl, status: ctx.home.status },
      checks,
      sourceStatuses: ALL_SOURCES_UNVERIFIED(),
      generatedAt: '2026-12-21T00:00:00.000Z',
    });
    const html = renderReport(result, { command: `node scripts/audit.mjs ${server.origin}/` });
    assert.match(html, /<!doctype html>/i);
    assert.match(html, /lang="en"/);
    assert.match(html, /name="viewport" content="width=device-width, initial-scale=1"/);
    assert.match(html, /prefers-reduced-motion/);
    assert.match(html, /UNVERIFIED/);
    assert.match(html, /http:\/\/127\.0\.0\.1:\d+\//);
    assert.equal(html.includes('<script>alert(1)</script>'), false, 'raw script leaked into report');
    assert.ok(html.includes(escapeHtml(`http://127.0.0.1`)));
    // bracket balance for major landmark elements
    assert.ok((html.match(/<article\b/g) || []).length === result.checks.length);
  } finally {
    await server.close();
  }
});

test('rendered report carries the accessibility and designer review fixes', async () => {
  const server = await withServer(badHandler);
  try {
    const ctx = await buildContext({ url: `${server.origin}/`, timeoutMs: 5000 });
    const result = buildResult({
      target: { inputUrl: `${server.origin}/`, finalUrl: ctx.home.finalUrl, status: ctx.home.status },
      checks: runChecks(ctx),
      sourceStatuses: ALL_SOURCES_UNVERIFIED(),
      generatedAt: '2026-12-21T00:00:00.000Z',
    });
    const html = renderReport(result, { command: `node scripts/audit.mjs ${server.origin}/` });
    // Sums are inside <main>; layer scores are named groups; tables have captions; evidence lists keep semantics.
    assert.ok(html.indexOf('id="summary"') > html.indexOf('<main id="main"'), 'summary must sit inside main');
    assert.match(html, /role="group" aria-label="[^"]+ score \d+ out of 100, grade [^"]+"/);
    assert.match(html, /<caption class="visually-hidden">Primary sources checked live<\/caption>/);
    assert.match(html, /<ul class="evidence" role="list">/);
    assert.match(html, /<div class="sources-wrap" tabindex="0" role="region" aria-label="Primary sources">/);
    assert.match(html, /<main id="main" tabindex="-1">/);
    // Sort: failures before warnings before passes inside a layer.
    const firstFail = html.indexOf('class="check check--fail"');
    const firstWarn = html.indexOf('class="check check--warn"');
    const lastPass = html.lastIndexOf('class="check check--pass"');
    if (firstFail !== -1 && firstWarn !== -1) assert.ok(firstFail < firstWarn, 'fail cards must precede warn cards');
    if (lastPass !== -1 && firstWarn !== -1) assert.ok(firstWarn < lastPass, 'warn cards must precede pass cards');
    // Passing cards do not repeat a Fix line.
    const passCards = html.match(/<article class="check check--pass"[\s\S]*?<\/article>/g) || [];
    assert.ok(passCards.length > 0, 'fixture should include passing cards');
    for (const card of passCards) assert.equal(card.includes('class="remediation"'), false, 'pass card must not carry a Fix line');
  } finally {
    await server.close();
  }
});

test('hidden honeypot controls are excluded from the label check', () => {
  const checks = runChecks({
    home: { finalUrl: 'https://example.com/', status: 200, headers: {} },
    html: `<html lang="en"><body><form><input id="_hp" aria-hidden="true" type="text" tabindex="-1" name="website"><label for="email">Email</label><input id="email" type="email"></form></body></html>`,
    css: '', cssCorpus: '', linkedCssCount: 0,
    artifacts: {
      llms: { status: 404, ok: false, body: '' }, robots: { status: 404, ok: false, body: '' },
      agentCard: { status: 404, ok: false, body: '' }, oauthMeta: { status: 404, ok: false, body: '' },
      securityTxt: { status: 404, ok: false, body: '' },
    },
  });
  assert.equal(checks.find((c) => c.id === 'hc-form-labels').status, 'pass');
});

test('@font-face declarations are not mistaken for element font stacks', () => {
  const cssCorpus = `
@font-face { font-family: Inter; src: url("/inter.woff2") format("woff2"); font-display: swap; }
:root { --font-inter: Inter; }
body { font-family: var(--font-inter), Inter, system-ui, sans-serif; }
`;
  const checks = runChecks({
    home: { finalUrl: 'https://example.com/', status: 200, headers: {} },
    html: '<html lang="en"></html>', css: cssCorpus, cssCorpus, linkedCssCount: 1,
    artifacts: {
      llms: { status: 404, ok: false, body: '' }, robots: { status: 404, ok: false, body: '' },
      agentCard: { status: 404, ok: false, body: '' }, oauthMeta: { status: 404, ok: false, body: '' },
      securityTxt: { status: 404, ok: false, body: '' },
    },
  });
  assert.equal(checks.find((c) => c.id === 'hc-typography').status, 'pass');
});

test('verifier regressions: permissive headers, incomplete metadata and weak fixtures do not pass', () => {
  const missing = { status: 404, ok: false, body: '' };
  const ctx = {
    home: {
      finalUrl: 'https://example.com/', status: 200,
      headers: {
        'content-security-policy': "script-src * 'unsafe-inline' 'unsafe-eval'",
        'permissions-policy': 'camera=*, microphone=*, geolocation=*',
      },
    },
    html: `<!doctype html><html><head><title>xxx</title><meta name="viewport" content="width=device-width, initial-scale=10"></head>
<body><h1>A</h1><h2>B</h2><h4>C</h4><label>Email <input type="email"></label></body></html>`,
    css: '@media print { body { color: #000; } }',
    cssCorpus: '@media print { body { color: #000; } }',
    linkedCssCount: 0,
    artifacts: {
      llms: missing,
      robots: { status: 200, ok: true, body: 'User-agent: *\nAllow: /\n' },
      agentCard: { status: 200, ok: true, body: JSON.stringify({ name: 'Card', url: 'https://example.com' }) },
      oauthMeta: { status: 200, ok: true, body: JSON.stringify({ authorization_servers: [] }) },
      securityTxt: { status: 200, ok: true, body: 'Contact: mailto:security@example.invalid\n' },
    },
  };
  const checks = runChecks(ctx, { mcpUrl: 'https://example.com/mcp', mcpProbe: { status: 401, wwwAuthenticate: 'Bearer' } });
  const c = (id) => checks.find((x) => x.id === id);
  assert.equal(c('gv-csp').status, 'fail', 'wildcard/unsafe CSP must not pass');
  assert.equal(c('gv-permissions-policy').status, 'fail', 'wildcard Permissions-Policy must not pass');
  assert.equal(c('gv-security-txt').status, 'warn', 'Contact without Expires must not pass');
  assert.equal(c('ar-a2a-card').status, 'warn', 'card missing A2A 1.0.0 required fields must not pass');
  assert.equal(c('ar-mcp-auth').status, 'warn', 'empty authorization_servers must not pass');
  assert.equal(c('ar-mcp-endpoint').status, 'warn', '401 Bearer without resource_metadata must not pass');
  assert.equal(c('hc-headings').status, 'warn', 'h2 to h4 jump must warn');
  assert.equal(c('hc-mobile-viewport').status, 'warn', 'initial-scale=10 must warn');
  assert.equal(c('hc-responsive').status, 'fail', 'print-only media query must not count as responsive');
  assert.equal(c('hc-form-labels').status, 'pass', 'wrapped label must be recognised');
  assert.equal(c('ar-robots').status, 'pass', 'missing Sitemap must not lower robots.txt below pass');
});

test('expired security.txt and default-src fallback are handled', () => {
  const missing = { status: 404, ok: false, body: '' };
  const ctx = {
    home: { finalUrl: 'https://example.com/', status: 200, headers: { 'content-security-policy': "default-src 'self'; script-src 'none'" } },
    html: '<html lang="en"><body><h1>A</h1><h2>B</h2></body></html>',
    css: '', cssCorpus: '', linkedCssCount: 0,
    artifacts: {
      llms: missing, robots: missing,
      agentCard: missing,
      oauthMeta: { status: 200, ok: true, body: JSON.stringify({ resource: 'https://example.com', authorization_servers: ['https://auth.example.com'] }) },
      securityTxt: { status: 200, ok: true, body: 'Contact: mailto:security@example.invalid\nExpires: 2020-01-01T00:00:00Z\n' },
    },
  };
  const checks = runChecks(ctx);
  const c = (id) => checks.find((x) => x.id === id);
  assert.equal(c('gv-csp').status, 'pass', 'script-src none must pass');
  assert.equal(c('gv-security-txt').status, 'warn', 'expired Expires must not pass');
  assert.equal(c('ar-mcp-auth').status, 'pass', 'resource plus authorization server must pass');
});

test('verifier boundary regressions: none with wildcard, date formats, A2A types, metadata URLs, heading start, zoom', () => {
  const missing = { status: 404, ok: false, body: '' };
  const ctx = {
    home: {
      finalUrl: 'https://example.com/', status: 200,
      headers: { 'content-security-policy': "script-src 'none' * 'unsafe-eval'" },
    },
    html: '<html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1.1"></head><body><h3>Starts at h3</h3><h1>Later</h1><h2>Section</h2></body></html>',
    css: '', cssCorpus: '', linkedCssCount: 0,
    artifacts: {
      llms: missing, robots: missing,
      agentCard: { status: 200, ok: true, body: JSON.stringify({
        name: 'Card', description: 'd', version: '1.0.0', capabilities: {},
        defaultInputModes: [42], defaultOutputModes: [null],
        supportedInterfaces: [{ url: 'https://example.com/a2a', protocolBinding: 'JSONRPC', protocolVersion: '1.0.0' }],
        skills: [{ id: 's', name: 'S', description: 'D', tags: [42] }],
      }) },
      oauthMeta: missing,
      securityTxt: { status: 200, ok: true, body: 'Contact:\nExpires: 12/31/2099\n' },
    },
  };
  const checks = runChecks(ctx, { mcpUrl: 'https://example.com/mcp', mcpProbe: { status: 401, wwwAuthenticate: 'Bearer resource_metadata="not a URL"' } });
  const c = (id) => checks.find((x) => x.id === id);
  assert.equal(c('gv-csp').status, 'fail', "'none' mixed with wildcard/unsafe-eval must fail");
  assert.equal(c('ar-a2a-card').status, 'warn', 'non-string mode/tag members must not pass');
  assert.equal(c('ar-mcp-endpoint').status, 'warn', 'relative resource_metadata must not pass');
  assert.equal(c('hc-headings').status, 'warn', 'outline starting at h3 must warn');
  assert.equal(c('hc-mobile-viewport').status, 'pass', 'maximum-scale=1.1 must not trigger a zoom warning');
  assert.equal(c('gv-security-txt').status, 'warn', 'US date format and empty Contact must not pass');

  const strict = runChecks({
    ...ctx,
    home: { finalUrl: 'https://example.com/', status: 200, headers: {} },
    html: '<html lang="en"><body><h1>A</h1><h2>B</h2></body></html>',
    artifacts: {
      ...ctx.artifacts,
      securityTxt: { status: 200, ok: true, body: 'Contact: mailto:security@example.invalid\nExpires: 2099-12-31T23:59:59Z\n' },
    },
  });
  assert.equal(strict.find((x) => x.id === 'gv-security-txt').status, 'pass', 'valid RFC 3339 Contact+Expires must pass');

  const vacant = runChecks({
    ...ctx,
    home: { finalUrl: 'https://example.com/', status: 200, headers: {} },
    html: '<html lang="en"><body><h1>A</h1><h2>B</h2></body></html>',
    artifacts: {
      ...ctx.artifacts,
      securityTxt: { status: 200, ok: true, body: 'Contact:\nExpires: 2099-12-31T23:59:59Z\n' },
    },
  });
  assert.equal(vacant.find((x) => x.id === 'gv-security-txt').status, 'warn', 'vacant Contact with valid Expires must warn');
});

test('escapeHtml neutralises all five HTML characters', () => {
  assert.equal(escapeHtml(`<script a="b">'&`), '&lt;script a=&quot;b&quot;&gt;&#39;&amp;');
});

function runCli(args, timeoutMs = 30000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => { child.kill(); resolve({ status: 'timeout', stdout, stderr }); }, timeoutMs);
    child.on('close', (code) => { clearTimeout(timer); resolve({ status: code, stdout, stderr }); });
  });
}

test('CLI end-to-end writes JSON and HTML and honours exit codes', async () => {
  const server = await withServer((req, res) => goodHandler(server.origin)(req, res));
  const dir = await mkdtemp(join(tmpdir(), 'awa-test-'));
  try {
    const jsonPath = join(dir, 'nested', 'audit.json');
    const htmlPath = join(dir, 'nested', 'report.html');
    const good = await runCli([`${server.origin}/`, '--json', jsonPath, '--html', htmlPath, '--no-source-check', '--quiet']);
    assert.equal(good.status, 0, `stderr: ${good.stderr}`);
    const parsed = JSON.parse(await readFile(jsonPath, 'utf8'));
    assert.equal(parsed.schema, 'starlight.agentic-web-audit.v0');
    assert.equal(parsed.author, 'Starlight Agentic Web Readiness Audit v0');
    assert.ok(parsed.checks.length >= 18);
    assert.ok(parsed.sources.every((s) => s.verified === false), '--no-source-check must mark sources unverified');
    const html = await readFile(htmlPath, 'utf8');
    assert.match(html, /Agentic Web Readiness Audit/);

    const threshold = await runCli([`${server.origin}/`, '--no-source-check', '--quiet', '--fail-under', '99']);
    assert.equal(threshold.status, 0, 'good fixture should clear --fail-under 99');

    const usage = await runCli(['--bogus']);
    assert.equal(usage.status, 2);
    const badUrl = await runCli(['ftp://example.com']);
    assert.equal(badUrl.status, 2);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('CLI exits 1 when a bad site misses --fail-under', async () => {
  const server = await withServer(badHandler);
  try {
    const res = await runCli([`${server.origin}/`, '--no-source-check', '--quiet', '--fail-under', '80']);
    assert.equal(res.status, 1, `stderr: ${res.stderr}`);
    assert.match(res.stderr, /below --fail-under 80/);
  } finally {
    await server.close();
  }
});
