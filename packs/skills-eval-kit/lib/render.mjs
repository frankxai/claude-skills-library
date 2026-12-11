// Terminal table and self-contained HTML report. No dependencies, no network.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s + ' '.repeat(n - s.length); };

export function renderTable(report, { color = false, limit = 40 } = {}) {
  const c = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const tag = { pass: c('32', 'PASS'), warn: c('33', 'WARN'), fail: c('31', 'FAIL') };
  const t = report.totals;
  const out = [];
  out.push(`skills-eval-kit ${report.version}: ${t.skills} skill(s) in ${report.root}`);
  out.push('');
  out.push(`${pad('CHECK', 8)} ${pad('SEVERITY', 8)} ${pad('SKILLS', 6)} ${pad('HITS', 5)} TITLE`);
  for (const ch of report.checks) {
    if (!ch.findings) continue;
    out.push(`${pad(ch.id, 8)} ${pad(ch.severity, 8)} ${pad(ch.skills, 6)} ${pad(ch.findings, 5)} ${ch.title}`);
  }
  if (!report.checks.some((ch) => ch.findings)) out.push('(no findings)');
  out.push('');
  const flagged = report.skills.filter((s) => s.status !== 'pass')
    .sort((a, b) => (a.status === b.status ? a.rel.localeCompare(b.rel) : a.status === 'fail' ? -1 : 1));
  if (flagged.length) {
    out.push(`${pad('STATUS', 6)} ${pad('ERR', 4)} ${pad('WARN', 4)} ${pad('SKILL', 44)} FIRST ISSUE`);
    for (const s of flagged.slice(0, limit)) {
      const e = s.findings.filter((f) => f.severity === 'error').length;
      const w = s.findings.filter((f) => f.severity === 'warn').length;
      const first = s.findings.find((f) => f.severity !== 'info');
      out.push(`${tag[s.status]}   ${pad(e, 4)} ${pad(w, 4)} ${pad(s.rel, 44)} ${first ? `${first.id} ${first.message}` : ''}`);
    }
    if (flagged.length > limit) out.push(`… ${flagged.length - limit} more in the JSON and HTML reports`);
    out.push('');
  }
  out.push(`pass ${t.pass} · warn ${t.warn} · fail ${t.fail} · ${t.errors} error(s), ${t.warnings} warning(s), ${t.infos} note(s)`);
  return out.join('\n');
}

export function renderHtml(report) {
  const t = report.totals;
  const groups = ['frontmatter', 'trigger', 'size', 'secrets', 'references'];
  const checkRows = report.checks.map((ch) => `<tr class="${ch.findings ? '' : 'zero'}"><td><code>${esc(ch.id)}</code></td><td>${esc(ch.group)}</td><td><span class="sev ${ch.severity}">${esc(ch.severity)}</span></td><td class="n">${ch.skills}</td><td class="n">${ch.findings}</td><td><b>${esc(ch.title)}</b><div class="why">${esc(ch.why)}</div></td></tr>`).join('\n');
  const groupCards = groups.map((g) => {
    const chs = report.checks.filter((c) => c.group === g);
    const inGroup = (f) => chs.some((c) => c.id === f.id);
    const sk = report.skills.filter((s) => s.findings.some((f) => inGroup(f) && f.severity !== 'info')).length;
    const all = report.skills.flatMap((s) => s.findings.filter(inGroup));
    const notes = all.filter((f) => f.severity === 'info').length;
    return `<div class="card"><div class="k">${esc(g)}</div><div class="v">${sk}</div><div class="s">skills with errors or warnings · ${all.length - notes} hit(s)${notes ? `, ${notes} note(s)` : ''}</div></div>`;
  }).join('');
  const skillRows = report.skills.map((s) => {
    const items = s.findings.map((f) => `<li><span class="sev ${f.severity}">${esc(f.severity)}</span> <code>${esc(f.id)}</code> ${esc(f.message)} <span class="loc">${esc(f.file)}${f.line ? `:${f.line}` : ''}</span></li>`).join('');
    const e = s.findings.filter((f) => f.severity === 'error').length;
    const w = s.findings.filter((f) => f.severity === 'warn').length;
    return `<details class="skill ${s.status}" data-status="${s.status}" data-q="${esc((s.rel + ' ' + s.findings.map((f) => f.id).join(' ')).toLowerCase())}"><summary><span class="st ${s.status}">${s.status.toUpperCase()}</span> <span class="name">${esc(s.rel)}</span> <span class="cnt">${e} err · ${w} warn · ${s.meta.bodyLines} lines · ~${s.meta.tokens} tok</span></summary>${s.meta.description ? `<p class="desc">${esc(s.meta.description)}</p>` : ''}${items ? `<ul>${items}</ul>` : '<p class="ok">No findings.</p>'}</details>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Skills Eval Report</title>
<style>
:root{--bg:#fafaf9;--fg:#1c1917;--mute:#57534e;--line:#e7e5e4;--card:#fff;--err:#b91c1c;--warn:#a16207;--info:#1d4ed8;--ok:#15803d;--code:#f5f5f4}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0c0a09;--fg:#f5f5f4;--mute:#a8a29e;--line:#292524;--card:#1c1917;--err:#f87171;--warn:#facc15;--info:#93c5fd;--ok:#4ade80;--code:#292524}}
:root[data-theme="dark"]{--bg:#0c0a09;--fg:#f5f5f4;--mute:#a8a29e;--line:#292524;--card:#1c1917;--err:#f87171;--warn:#facc15;--info:#93c5fd;--ok:#4ade80;--code:#292524}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1080px;margin:0 auto;padding:32px 16px 64px}h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:36px 0 12px}
.sub{color:var(--mute);margin:0 0 24px}code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--code);padding:1px 5px;border-radius:4px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px}
.k{color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.06em}.v{font-size:28px;font-weight:650;font-variant-numeric:tabular-nums}.s{color:var(--mute);font-size:13px}
.v.fail{color:var(--err)}.v.warn{color:var(--warn)}.v.pass{color:var(--ok)}
.tbl{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--card)}table{border-collapse:collapse;width:100%;min-width:640px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:12px;color:var(--mute);text-transform:uppercase;letter-spacing:.05em}
td.n{text-align:right;font-variant-numeric:tabular-nums}tr.zero{opacity:.55}.why{color:var(--mute);font-size:13px}
.sev{font-size:11px;font-weight:600;text-transform:uppercase;padding:1px 6px;border-radius:4px;border:1px solid currentColor}.sev.error{color:var(--err)}.sev.warn{color:var(--warn)}.sev.info{color:var(--info)}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.bar input{flex:1;min-width:200px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg);font:inherit}
.bar button{padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg);font:inherit;cursor:pointer}.bar button[aria-pressed="true"]{border-color:var(--fg)}
details.skill{background:var(--card);border:1px solid var(--line);border-radius:8px;margin:6px 0;padding:8px 12px}summary{cursor:pointer;display:flex;gap:10px;flex-wrap:wrap;align-items:baseline}
.st{font-size:11px;font-weight:700;width:38px}.st.fail{color:var(--err)}.st.warn{color:var(--warn)}.st.pass{color:var(--ok)}.name{font-family:ui-monospace,monospace;font-size:13px;word-break:break-all}.cnt{color:var(--mute);font-size:12px;margin-left:auto}
.desc{color:var(--mute);font-size:13px;margin:8px 0}ul{margin:8px 0 4px;padding-left:18px}li{margin:4px 0;font-size:14px}.loc{color:var(--mute);font-size:12px;font-family:ui-monospace,monospace;word-break:break-all}.ok{color:var(--ok);font-size:13px}
footer{margin-top:40px;color:var(--mute);font-size:13px}
</style></head><body><main>
<h1>Skills Eval Report</h1>
<p class="sub">${t.skills} skill(s) in <code>${esc(report.root)}</code> · skills-eval-kit ${esc(report.version)}${report.generatedAt ? ` · ${esc(report.generatedAt)}` : ''} · static checks only, no model calls</p>
<div class="cards">
<div class="card"><div class="k">skills</div><div class="v">${t.skills}</div><div class="s">SKILL.md folders found</div></div>
<div class="card"><div class="k">pass</div><div class="v pass">${t.pass}</div><div class="s">no errors or warnings</div></div>
<div class="card"><div class="k">warn</div><div class="v warn">${t.warn}</div><div class="s">${t.warnings} warning(s)</div></div>
<div class="card"><div class="k">fail</div><div class="v fail">${t.fail}</div><div class="s">${t.errors} error(s)</div></div>
</div>
<h2>By area</h2><div class="cards">${groupCards}</div>
<h2>Checks</h2><div class="tbl"><table><thead><tr><th>ID</th><th>Area</th><th>Severity</th><th>Skills</th><th>Hits</th><th>Rule and reason</th></tr></thead><tbody>
${checkRows}
</tbody></table></div>
<h2>Skills</h2>
<div class="bar"><input id="q" type="search" placeholder="Filter by path or check id, for example TRG005" aria-label="Filter skills">
<button data-f="all" aria-pressed="true">All</button><button data-f="fail" aria-pressed="false">Fail</button><button data-f="warn" aria-pressed="false">Warn</button><button data-f="pass" aria-pressed="false">Pass</button></div>
<div id="list">
${skillRows}
</div>
<footer>Static analysis of SKILL.md folders. It checks how a skill is written, not whether it changes what an agent does; pair it with a behavioural eval for that. Secret values are never printed.</footer>
</main>
<script>
(function(){var q=document.getElementById('q'),f='all',bs=document.querySelectorAll('.bar button'),items=document.querySelectorAll('details.skill');
function apply(){var v=q.value.trim().toLowerCase();items.forEach(function(d){var ok=(f==='all'||d.dataset.status===f)&&(!v||d.dataset.q.indexOf(v)>-1);d.style.display=ok?'':'none';});}
q.addEventListener('input',apply);bs.forEach(function(b){b.addEventListener('click',function(){f=b.dataset.f;bs.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});apply();});});})();
</script>
</body></html>
`;
}
