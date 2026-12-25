const STATUS_LABEL = { pass: 'Pass', warn: 'Warn', fail: 'Fail' };

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  try {
    return new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  } catch {
    return iso;
  }
}

function sourceVerified(source) {
  if (!source) return { label: 'UNVERIFIED', kind: 'fail', detail: 'source not recorded' };
  if (source.verified) return { label: `LIVE HTTP ${source.status}`, kind: 'pass', detail: `checked ${formatDate(source.checkedAt)}` };
  return { label: 'UNVERIFIED', kind: 'fail', detail: source.error ? `fetch failed: ${source.error}` : `HTTP ${source.status ?? 'error'} at ${formatDate(source.checkedAt)}` };
}

function gradeTone(score) {
  if (score >= 90) return 'pass';
  if (score >= 60) return 'warn';
  return 'fail';
}

const STATUS_RANK = { fail: 0, warn: 1, pass: 2 };

function checkCard(c, sourcesById) {
  const spec = c.spec || {};
  const live = sourcesById.get(spec.id);
  const verified = sourceVerified(live);
  const evidence = c.evidence.map((line) => `<li><code>${escapeHtml(line)}</code></li>`).join('\n');
  const secondary = c.secondarySpec
    ? `<span class="spec secondary">also: <a href="${escapeHtml(c.secondarySpec.url)}" rel="noreferrer noopener">${escapeHtml(c.secondarySpec.title)}</a></span>`
    : '';
  const caveat = c.caveat ? `<p class="caveat">${escapeHtml(c.caveat)}</p>` : '';
  const remediation = c.status === 'pass'
    ? ''
    : `\n  <p class="remediation"><strong>Fix:</strong> ${escapeHtml(c.remediation)}</p>`;
  return `
<article class="check check--${escapeHtml(c.status)}" id="check-${escapeHtml(c.id)}">
  <header class="check__head">
    <span class="badge badge--${escapeHtml(c.status)}">${escapeHtml(STATUS_LABEL[c.status] || c.status)}</span>
    <h3>${escapeHtml(c.title)}</h3>
    <span class="check__id">${escapeHtml(c.id)} · weight ${escapeHtml(c.weight)}</span>
  </header>
  <ul class="evidence" role="list">
    ${evidence}
  </ul>
  ${caveat}
  ${remediation}
  <footer class="check__foot">
    <span class="spec">Source: <a href="${escapeHtml(spec.url)}" rel="noreferrer noopener">${escapeHtml(spec.title)}</a> <span class="spec__status">(${escapeHtml(spec.status)})</span></span>
    ${secondary}
    <span class="source-live source-live--${verified.kind}" title="${escapeHtml(verified.detail)}" aria-label="${escapeHtml(verified.label)} ${escapeHtml(verified.detail)}">${escapeHtml(verified.label)}</span>
  </footer>
</article>`;
}

function layerSection(layer, checks, sourcesById) {
  const owned = checks
    .filter((c) => c.layer === layer.id)
    .sort((a, b) => (STATUS_RANK[a.status] ?? 3) - (STATUS_RANK[b.status] ?? 3));
  const cards = owned.map((c) => checkCard(c, sourcesById)).join('\n');
  const pct = Math.max(0, Math.min(100, layer.score));
  return `
<section class="layer" id="layer-${escapeHtml(layer.id)}" aria-labelledby="layer-title-${escapeHtml(layer.id)}">
  <div class="layer__head">
    <div>
      <h2 id="layer-title-${escapeHtml(layer.id)}">${escapeHtml(layer.title)}</h2>
      <p class="layer__blurb">${escapeHtml(layer.blurb)}</p>
    </div>
    <div class="layer__score tone-${gradeTone(layer.score)}" role="group" aria-label="${escapeHtml(layer.title)} score ${layer.score} out of 100, grade ${escapeHtml(layer.grade)}">
      <span class="layer__number">${layer.score}</span>
      <span class="layer__grade">${escapeHtml(layer.grade)}</span>
    </div>
  </div>
  <div class="meter" role="img" aria-label="${escapeHtml(layer.title)} ${pct} percent">
    <span style="width:${pct}%"></span>
  </div>
  <p class="layer__counts">${layer.counts.pass} pass · ${layer.counts.warn} warn · ${layer.counts.fail} fail · ${layer.checks} checks</p>
  <div class="checks">
    ${cards}
  </div>
</section>`;
}

function sourcesTable(sources) {
  const rows = sources.map((s) => {
    const v = sourceVerified(s);
    return `<tr>
      <td><a href="${escapeHtml(s.url)}" rel="noreferrer noopener">${escapeHtml(s.title)}</a><br><span class="table-sub">${escapeHtml(s.id)}</span></td>
      <td>${escapeHtml(s.publisher)}</td>
      <td><span class="source-live source-live--${v.kind}">${escapeHtml(v.label)}</span><br><span class="table-sub">${escapeHtml(v.detail)}</span></td>
    </tr>`;
  }).join('\n');
  return `<table class="sources">
    <caption class="visually-hidden">Primary sources checked live</caption>
    <thead><tr><th scope="col">Source</th><th scope="col">Publisher</th><th scope="col">Live check</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

export function renderReport(result, { command = '' } = {}) {
  const sourcesById = new Map(result.sources.map((s) => [s.id, s]));
  const target = result.target?.finalUrl || result.target?.inputUrl || 'unknown target';
  let host = target;
  try { host = new URL(target).host; } catch { /* keep raw */ }
  const layers = result.layers.map((layer) => layerSection(layer, result.checks, sourcesById)).join('\n');
  const limits = result.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n');
  const commandBlock = command ? `<pre class="command"><code>${escapeHtml(command)}</code></pre>` : '';
  const errorNote = result.target?.error
    ? `<p class="error-note">Target fetch error: ${escapeHtml(result.target.error)}</p>`
    : '';
  const verifiedCount = result.sources.filter((s) => s.verified).length;

  return `<!doctype html>
<html lang="en" data-audit-schema="${escapeHtml(result.schema)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Agentic Web Readiness Audit · ${escapeHtml(host)}</title>
<meta name="description" content="Starlight Agentic Web Readiness Audit v0 report for ${escapeHtml(host)}: human craft, agent readiness and governance signals with cited primary sources.">
<meta name="generator" content="Starlight Agentic Web Readiness Audit v0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
:root {
  color-scheme: light dark;
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, "Cascadia Mono", "Segoe UI Mono", Menlo, Consolas, monospace;
  --bg: #f4f2ee;
  --surface: #ffffff;
  --surface-2: #faf9f6;
  --ink: #14171c;
  --muted: #565d68;
  --line: #dedbd4;
  --line-strong: #c7c3ba;
  --accent: #1e4bc8;
  --accent-ink: #ffffff;
  --pass: #0c6b43;
  --pass-bg: #e4f4ec;
  --warn: #7d5300;
  --warn-bg: #fbf0d9;
  --fail: #a9241d;
  --fail-bg: #fbe6e4;
  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 22px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --space-8: 64px;
  --shadow: 0 1px 2px rgba(20, 23, 28, 0.06), 0 8px 24px rgba(20, 23, 28, 0.05);
  --measure: 68ch;
  --max: 1120px;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0d1014;
    --surface: #151a21;
    --surface-2: #11151b;
    --ink: #eef1f6;
    --muted: #a3acba;
    --line: #27303b;
    --line-strong: #3a4655;
    --accent: #8fb0ff;
    --accent-ink: #0d1014;
    --pass: #74dea8;
    --pass-bg: #133325;
    --warn: #f0c169;
    --warn-bg: #3a2c10;
    --fail: #ff9b93;
    --fail-bg: #3d1a18;
    --shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px rgba(0, 0, 0, 0.35);
  }
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--accent); text-underline-offset: 3px; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; border-radius: 4px; }
.skip-link {
  position: absolute; left: var(--space-4); top: -60px; z-index: 10;
  background: var(--accent); color: var(--accent-ink); padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm); font-weight: 600; text-decoration: none;
}
.skip-link:focus { top: var(--space-4); }
.visually-hidden {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
}
.shell { max-width: var(--max); margin: 0 auto; padding: 0 var(--space-5); }
.masthead { padding: var(--space-7) 0 var(--space-6); border-bottom: 1px solid var(--line); }
.eyebrow {
  margin: 0 0 var(--space-3); font-family: var(--font-mono); font-size: 0.8125rem;
  letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted);
}
.toc { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); margin: var(--space-5) 0 0; font-family: var(--font-mono); font-size: 0.8125rem; }
.toc a { text-decoration: none; }
.toc a:hover, .toc a:focus-visible { text-decoration: underline; }
h1 {
  margin: 0; font-size: clamp(2rem, 1.2rem + 3.4vw, 3.6rem); line-height: 1.04;
  letter-spacing: -0.03em; font-weight: 700; overflow-wrap: anywhere;
}
.lede { margin: var(--space-4) 0 0; max-width: var(--measure); color: var(--muted); font-size: 1.06rem; }
.target-line { margin: var(--space-4) 0 0; font-family: var(--font-mono); font-size: 0.86rem; overflow-wrap: anywhere; }
.meta-line { margin: var(--space-2) 0 0; color: var(--muted); font-size: 0.86rem; }
.error-note { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border-radius: var(--radius-sm); background: var(--fail-bg); color: var(--fail); font-weight: 600; }
.summary {
  display: grid; grid-template-columns: minmax(220px, 0.9fr) repeat(3, minmax(0, 1fr));
  gap: var(--space-4); padding: var(--space-6) 0; border-bottom: 1px solid var(--line);
}
.score-card {
  background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-md);
  padding: var(--space-5); box-shadow: var(--shadow);
}
.score-card--overall { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.score-card--overall .score-label, .score-card--overall .score-sub { color: var(--bg); opacity: 0.78; }
.score-label { display: block; font-family: var(--font-mono); font-size: 0.8125rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.score-value { display: flex; align-items: baseline; gap: var(--space-2); margin: var(--space-2) 0 var(--space-1); }
.score-number { font-size: clamp(2.2rem, 1.6rem + 2vw, 3.2rem); font-weight: 700; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums; }
.score-grade { font-family: var(--font-mono); font-size: 1rem; font-weight: 600; }
.score-sub { margin: var(--space-2) 0 0; font-size: 0.8125rem; color: var(--muted); }
.meter { height: 8px; margin-top: var(--space-3); border-radius: 999px; background: var(--line-strong); overflow: hidden; }
.meter > span { display: block; height: 100%; background: var(--accent); border-radius: inherit; }
.score-card--overall .meter { background: var(--bg); opacity: 0.9; }
.score-card--overall .score-sub { color: var(--bg); }
.tone-pass .score-grade, .tone-pass .layer__grade { color: var(--pass); }
.tone-warn .score-grade, .tone-warn .layer__grade { color: var(--warn); }
.tone-fail .score-grade, .tone-fail .layer__grade { color: var(--fail); }
.tone-pass .layer__number { color: var(--pass); }
.tone-warn .layer__number { color: var(--warn); }
.tone-fail .layer__number { color: var(--fail); }
main { padding-bottom: var(--space-8); }
main[tabindex="-1"]:focus { outline: none; }
.layer { padding: var(--space-7) 0; border-bottom: 1px solid var(--line); }
.layer__head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-4); flex-wrap: wrap; }
h2 { margin: 0; font-size: clamp(1.4rem, 1.1rem + 1.2vw, 2rem); letter-spacing: -0.02em; line-height: 1.15; }
.layer__blurb { margin: var(--space-2) 0 0; max-width: var(--measure); color: var(--muted); }
.layer__score { display: flex; align-items: baseline; gap: var(--space-2); font-variant-numeric: tabular-nums; }
.layer__number { font-size: 2.4rem; font-weight: 700; letter-spacing: -0.04em; line-height: 1; }
.layer__grade { font-family: var(--font-mono); color: var(--muted); font-weight: 600; }
.layer__counts { margin: var(--space-3) 0 var(--space-5); font-family: var(--font-mono); font-size: 0.8125rem; color: var(--muted); }
.checks { display: grid; gap: var(--space-4); }
.check {
  background: var(--surface); border: 1px solid var(--line); border-left: 4px solid var(--line-strong);
  border-radius: var(--radius-md); padding: var(--space-5); box-shadow: var(--shadow);
}
.check--pass { border-left-color: var(--pass); }
.check--warn { border-left-color: var(--warn); }
.check--fail { border-left-color: var(--fail); }
.check__head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.check__head h3 { margin: 0; font-size: 1.08rem; line-height: 1.3; flex: 1 1 260px; }
.check__id { font-family: var(--font-mono); font-size: 0.8125rem; color: var(--muted); }
.badge {
  display: inline-flex; align-items: center; padding: 2px var(--space-3); border-radius: 999px;
  font-family: var(--font-mono); font-size: 0.8125rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
}
.badge--pass { background: var(--pass-bg); color: var(--pass); }
.badge--warn { background: var(--warn-bg); color: var(--warn); }
.badge--fail { background: var(--fail-bg); color: var(--fail); }
.evidence { list-style: none; margin: var(--space-3) 0 0; padding: 0; display: grid; gap: var(--space-2); }
.evidence code {
  display: block; font-family: var(--font-mono); font-size: 0.8rem; line-height: 1.5;
  background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-3); overflow-wrap: anywhere; white-space: pre-wrap;
}
.caveat { margin: var(--space-3) 0 0; font-size: 0.86rem; color: var(--muted); border-left: 2px solid var(--line-strong); padding-left: var(--space-3); }
.remediation { margin: var(--space-3) 0 0; font-size: 0.92rem; }
.check__foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); margin-top: var(--space-4); padding-top: var(--space-3); border-top: 1px solid var(--line); font-size: 0.8rem; color: var(--muted); }
.spec__status { color: var(--muted); }
.source-live { font-family: var(--font-mono); font-size: 0.8125rem; font-weight: 700; letter-spacing: 0.04em; padding: 2px var(--space-2); border-radius: var(--radius-sm); }
.source-live--pass { background: var(--pass-bg); color: var(--pass); }
.source-live--fail { background: var(--fail-bg); color: var(--fail); }
.method { padding: var(--space-7) 0; }
.method h2 { margin-bottom: var(--space-4); }
.method ul { max-width: var(--measure); padding-left: 1.2rem; color: var(--muted); display: grid; gap: var(--space-2); }
.command { margin: var(--space-4) 0 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--radius-md); padding: var(--space-4); overflow-x: auto; font-size: 0.82rem; }
.command code { font-family: var(--font-mono); }
.sources-wrap { margin-top: var(--space-5); overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--surface); }
.sources { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.sources th, .sources td { text-align: left; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--line); vertical-align: top; overflow-wrap: anywhere; }
.sources th { font-family: var(--font-mono); font-size: 0.8125rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); background: var(--surface-2); }
.sources tr:last-child td { border-bottom: 0; }
.table-sub { color: var(--muted); font-size: 0.8125rem; font-family: var(--font-mono); }
footer.page-foot { padding: var(--space-5) 0 var(--space-7); color: var(--muted); font-size: 0.82rem; border-top: 1px solid var(--line); }
@media (max-width: 900px) {
  .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .score-card--overall { grid-column: 1 / -1; }
}
@media (max-width: 560px) {
  .shell { padding: 0 var(--space-4); }
  .summary { grid-template-columns: 1fr; }
  .masthead { padding-top: var(--space-6); }
  .check { padding: var(--space-4); }
  .layer { padding: var(--space-6) 0; }
}
</style>
</head>
<body>
<a class="skip-link" href="#main">Skip to report</a>
<div class="shell">
  <header class="masthead">
    <p class="eyebrow">Starlight Intelligence · audit report v0</p>
    <h1>Agentic Web Readiness Audit</h1>
    <p class="lede">A reproducible read on whether this site is usable by people and legible to agents: human craft, machine-readable surfaces, and governance signals. Every check cites a primary source fetched live.</p>
    <p class="target-line">${escapeHtml(target)}</p>
    <p class="meta-line">Generated ${escapeHtml(formatDate(result.generatedAt))} · ${escapeHtml(result.author)} · ${escapeHtml(result.harness)} · ${escapeHtml(verifiedCount)}/${result.sources.length} sources answered HTTP 200</p>
    ${errorNote}
    <nav class="toc" aria-label="Report sections">
      <a href="#summary">Overall</a>
      ${result.layers.map((l) => `<a href="#layer-${escapeHtml(l.id)}">${escapeHtml(l.title)}</a>`).join('\n      ')}
      <a href="#method">Method and sources</a>
    </nav>
  </header>

  <main id="main" tabindex="-1">
    <section class="summary" id="summary" aria-label="Score summary">
      <div class="score-card score-card--overall">
        <span class="score-label">Overall</span>
        <div class="score-value"><span class="score-number">${result.overall.score}</span><span class="score-grade">${escapeHtml(result.overall.grade)}</span></div>
        <div class="meter" role="img" aria-label="Overall score ${result.overall.score} percent"><span style="width:${Math.max(0, Math.min(100, result.overall.score))}%"></span></div>
        <p class="score-sub">Human craft 50% · Agent readiness 30% · Governance 20%</p>
      </div>
      ${result.layers.map((l) => `
      <div class="score-card tone-${gradeTone(l.score)}">
        <span class="score-label">${escapeHtml(l.title)}</span>
        <div class="score-value"><span class="score-number">${l.score}</span><span class="score-grade">${escapeHtml(l.grade)}</span></div>
        <div class="meter" role="img" aria-label="${escapeHtml(l.title)} ${l.score} percent"><span style="width:${Math.max(0, Math.min(100, l.score))}%"></span></div>
        <p class="score-sub">${l.counts.pass} pass · ${l.counts.warn} warn · ${l.counts.fail} fail</p>
      </div>`).join('\n')}
    </section>

    ${layers}

    <section class="method" id="method" aria-labelledby="method-title">
      <h2 id="method-title">Method, sources and limits</h2>
      <ul>
        ${limits}
      </ul>
      ${commandBlock}
      <div class="sources-wrap" tabindex="0" role="region" aria-label="Primary sources">
        ${sourcesTable(result.sources)}
      </div>
    </section>
  </main>

  <footer class="page-foot">
    <p>${escapeHtml(result.author)} · harness ${escapeHtml(result.harness)} · schema ${escapeHtml(result.schema)} · generated ${escapeHtml(formatDate(result.generatedAt))}.</p>
    <p>Self-contained HTML: no external fonts, scripts or trackers. Re-run the command above to reproduce the score.</p>
  </footer>
</div>
</body>
</html>`;
}
