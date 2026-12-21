#!/usr/bin/env node
/**
 * Starlight Agentic Web Readiness Audit v0
 *
 * Usage:
 *   node scripts/audit.mjs https://example.com --json audit.json --html report.html
 *   node scripts/audit.mjs https://example.com --out ./reports/example
 *   node scripts/audit.mjs https://example.com --mcp-url https://example.com/mcp
 *   node scripts/audit.mjs --verify-sources
 *
 * Exit codes: 0 audit completed (or --verify-sources all live)
 *             1 --fail-under threshold not met (or a cited source is unreachable with --verify-sources)
 *             2 usage or runtime error
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES } from './sources.mjs';
import { buildContext, runChecks, buildResult } from './checks.mjs';
import { renderReport } from './report.mjs';

const VERSION = '0.1.0';
const UA = 'StarlightAgenticWebAudit/0.1 (+https://github.com/frankxai/claude-skills-library)';
const HERE = dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const opts = {
    url: null, json: null, html: null, out: null, mcpUrl: null,
    sourceCheck: true, timeoutMs: 15000, failUnder: null, quiet: false,
    verifySources: false, help: false, version: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new UsageError(`${a} requires a value`);
      i += 1;
      return argv[i];
    };
    if (a === '--json') opts.json = next();
    else if (a === '--html') opts.html = next();
    else if (a === '--out') opts.out = next();
    else if (a === '--mcp-url') opts.mcpUrl = next();
    else if (a === '--no-source-check') opts.sourceCheck = false;
    else if (a === '--timeout') opts.timeoutMs = Number(next());
    else if (a === '--fail-under') opts.failUnder = Number(next());
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--verify-sources') opts.verifySources = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--version' || a === '-v') opts.version = true;
    else if (a.startsWith('--')) throw new UsageError(`Unknown option: ${a}`);
    else if (!opts.url) opts.url = a;
    else throw new UsageError(`Unexpected argument: ${a}`);
  }
  if (opts.timeoutMs && (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs < 500)) throw new UsageError('--timeout must be a number of milliseconds >= 500');
  if (opts.failUnder !== null && (!Number.isFinite(opts.failUnder) || opts.failUnder < 0 || opts.failUnder > 100)) throw new UsageError('--fail-under must be between 0 and 100');
  return opts;
}

class UsageError extends Error {}

const HELP = `Starlight Agentic Web Readiness Audit v${VERSION}

Scores a live site on human craft (tokens, typography, accessibility, mobile),
agent readiness (llms.txt, Schema.org, A2A, WebMCP, MCP authorization) and
governance (HTTPS, HSTS, CSP, Permissions-Policy, security.txt). Every check
cites a primary source fetched live; unreachable sources are marked UNVERIFIED.

Usage:
  node scripts/audit.mjs <url> [options]
  node scripts/audit.mjs --verify-sources

Options:
  --json <file>      Write the machine-readable result JSON
  --html <file>      Write the self-contained HTML report
  --out <dir>        Write audit.json and report.html into <dir>
  --mcp-url <url>    Also probe a declared MCP endpoint with initialize
  --no-source-check  Skip live source verification (sources show UNVERIFIED)
  --timeout <ms>     Per-request timeout (default 15000)
  --fail-under <n>   Exit 1 when the overall score is below n
  --quiet            Suppress the text summary
  --verify-sources   Only fetch every cited source and print its HTTP status
  --version, --help
`;

async function verifySources({ fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const checkedAt = new Date().toISOString();
  const results = new Array(SOURCES.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(5, SOURCES.length) }, async () => {
    while (cursor < SOURCES.length) {
      const idx = cursor;
      cursor += 1;
      const s = SOURCES[idx];
      try {
        const res = await fetchImpl(s.url, {
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
          headers: { 'user-agent': UA },
        });
        await res.arrayBuffer().catch(() => {});
        results[idx] = { ...s, status: res.status, verified: res.status === 200, checkedAt, error: null };
      } catch (err) {
        results[idx] = { ...s, status: 0, verified: false, checkedAt, error: err?.message || String(err) };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function probeMcp(mcpUrl, { fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const payload = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'starlight-agentic-web-audit', version: VERSION },
    },
  };
  try {
    const res = await fetchImpl(mcpUrl, {
      method: 'POST',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'user-agent': UA,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    const out = {
      status: res.status,
      wwwAuthenticate: res.headers.get('www-authenticate') || '',
      jsonRpcResult: null,
      error: null,
    };
    if (res.status === 200) {
      try {
        const parsed = JSON.parse(text);
        out.jsonRpcResult = parsed.result || null;
        if (!out.jsonRpcResult && parsed.error) out.error = `JSON-RPC error: ${parsed.error.message || 'unknown'}`;
      } catch {
        const dataLine = text.split(/\r?\n/).find((line) => line.startsWith('data:'));
        if (dataLine) {
          try {
            const parsed = JSON.parse(dataLine.slice(5).trim());
            out.jsonRpcResult = parsed.result || null;
          } catch {
            out.error = 'response was not JSON or SSE JSON-RPC';
          }
        } else {
          out.error = '200 response was neither JSON nor SSE';
        }
      }
    }
    return out;
  } catch (err) {
    return { status: 0, wwwAuthenticate: '', jsonRpcResult: null, error: err?.message || String(err) };
  }
}

function summaryText(result) {
  const lines = [];
  lines.push(`Agentic Web Readiness Audit v${VERSION}`);
  lines.push(`Target: ${result.target.finalUrl || result.target.inputUrl} (HTTP ${result.target.status})`);
  lines.push(`Overall: ${result.overall.score}/100 (${result.overall.grade})`);
  for (const layer of result.layers) {
    lines.push(`  ${layer.title}: ${layer.score}/100 (${layer.grade}) — ${layer.counts.pass} pass, ${layer.counts.warn} warn, ${layer.counts.fail} fail`);
  }
  lines.push('Checks:');
  for (const c of result.checks) {
    lines.push(`  [${c.status.toUpperCase()}] ${c.id} (${c.weight}) ${c.title}`);
  }
  for (const layer of result.layers) {
    const fails = result.checks.filter((c) => c.layer === layer.id && c.status !== 'pass');
    if (fails.length) {
      lines.push(`Fix first (${layer.title}):`);
      for (const c of fails.slice(0, 4)) lines.push(`  - ${c.id}: ${c.remediation}`);
    }
  }
  const unverified = result.sources.filter((s) => !s.verified);
  lines.push(`Sources: ${result.sources.length - unverified.length}/${result.sources.length} answered HTTP 200.`);
  if (unverified.length) lines.push(`  UNVERIFIED: ${unverified.map((s) => s.id).join(', ')}`);
  return lines.join('\n');
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    console.error('Run with --help for usage.');
    process.exit(2);
  }
  if (opts.help) { process.stdout.write(HELP); return; }
  if (opts.version) { console.log(VERSION); return; }

  if (opts.verifySources) {
    const sources = await verifySources({ timeoutMs: opts.timeoutMs });
    for (const s of sources) {
      console.log(`${s.verified ? 'OK  ' : 'FAIL'} ${String(s.status).padEnd(3)} ${s.id.padEnd(22)} ${s.url}${s.error ? ` (${s.error})` : ''}`);
    }
    const bad = sources.filter((s) => !s.verified);
    console.log(`\n${sources.length - bad.length}/${sources.length} sources answered HTTP 200.`);
    process.exit(bad.length ? 1 : 0);
  }

  if (!opts.url) {
    console.error('A target URL is required. Run with --help for usage.');
    process.exit(2);
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(opts.url);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('protocol must be http or https');
  } catch (err) {
    console.error(`Invalid URL "${opts.url}": ${err.message}`);
    process.exit(2);
  }
  if (opts.mcpUrl) {
    try { new URL(opts.mcpUrl); } catch (err) { console.error(`Invalid --mcp-url: ${err.message}`); process.exit(2); }
  }

  try {
    const fetchImpl = globalThis.fetch;
    const [sources, ctx, mcpProbe] = await Promise.all([
      opts.sourceCheck
        ? verifySources({ fetchImpl, timeoutMs: opts.timeoutMs })
        : Promise.resolve(SOURCES.map((s) => ({ ...s, status: null, verified: false, checkedAt: new Date().toISOString(), error: 'source check disabled (--no-source-check)' }))),
      buildContext({ url: parsedUrl.href, fetchImpl, timeoutMs: opts.timeoutMs }),
      opts.mcpUrl ? probeMcp(opts.mcpUrl, { fetchImpl, timeoutMs: opts.timeoutMs }) : Promise.resolve(null),
    ]);

    const checks = runChecks(ctx, { mcpUrl: opts.mcpUrl, mcpProbe });
    const result = buildResult({
      target: {
        inputUrl: parsedUrl.href,
        finalUrl: ctx.home.finalUrl || parsedUrl.href,
        status: ctx.home.status,
        error: ctx.home.error,
      },
      checks,
      sourceStatuses: sources,
      mcpUrl: opts.mcpUrl,
    });

    const outDir = opts.out ? resolve(opts.out) : null;
    const jsonPath = opts.json ? resolve(opts.json) : outDir ? join(outDir, 'audit.json') : null;
    const htmlPath = opts.html ? resolve(opts.html) : outDir ? join(outDir, 'report.html') : null;

    if (jsonPath) {
      await mkdir(dirname(jsonPath), { recursive: true });
      await writeFile(jsonPath, JSON.stringify(result, null, 2) + '\n', 'utf8');
    }
    if (htmlPath) {
      await mkdir(dirname(htmlPath), { recursive: true });
      const reproduce = `node packs/agentic-web-audit/scripts/audit.mjs ${parsedUrl.href}${opts.mcpUrl ? ` --mcp-url ${opts.mcpUrl}` : ''} --out <dir>`;
      await writeFile(htmlPath, renderReport(result, { command: reproduce }), 'utf8');
    }

    if (!opts.quiet) {
      console.log(summaryText(result));
      if (jsonPath) console.log(`JSON: ${jsonPath}`);
      if (htmlPath) console.log(`HTML: ${htmlPath}`);
    }

    if (opts.failUnder !== null && result.overall.score < opts.failUnder) {
      console.error(`Overall score ${result.overall.score} is below --fail-under ${opts.failUnder}.`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`Audit failed: ${err?.stack || err}`);
    process.exit(2);
  }
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  main();
}

export { parseArgs, verifySources, probeMcp, summaryText, HELP, VERSION, HERE };
