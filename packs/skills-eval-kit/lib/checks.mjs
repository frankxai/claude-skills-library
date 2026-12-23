// Every check the kit runs. Each finding is { id, severity, message, file, line? }.
// Rules cite their source in CHECKS[id].why so a reader can disagree with the
// rule rather than with the tool.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';

export const CHECKS = {
  // ---------------------------------------------------------------- frontmatter
  FM001: { group: 'frontmatter', severity: 'error', title: 'Frontmatter missing or malformed', why: 'Claude Code reads name and description from the YAML block between the first two --- lines. Without it the skill is never discovered.' },
  FM002: { group: 'frontmatter', severity: 'error', title: 'name missing', why: 'name is required by the Agent Skills spec.' },
  FM003: { group: 'frontmatter', severity: 'error', title: 'name format invalid', why: 'Spec: lowercase letters, digits and single hyphens, at most 64 characters, no leading, trailing or doubled hyphen.' },
  FM004: { group: 'frontmatter', severity: 'error', title: 'name does not match its folder', why: 'Spec: name must equal the parent directory name.' },
  FM005: { group: 'frontmatter', severity: 'error', title: 'description missing', why: 'The description is the only text the model sees before it decides to load the skill.' },
  FM006: { group: 'frontmatter', severity: 'error', title: 'description over 1024 characters', why: 'Spec limit is 1024 characters.' },
  FM007: { group: 'frontmatter', severity: 'info', title: 'Key outside the spec and Claude Code extensions', why: 'Other clients ignore unknown keys; portable data belongs under metadata.' },
  FM008: { group: 'frontmatter', severity: 'warn', title: 'name uses a reserved word', why: 'Anthropic reserves "anthropic" and "claude" in skill names.' },
  FM009: { group: 'frontmatter', severity: 'error', title: 'File not named exactly SKILL.md', why: 'Discovery is case-sensitive on Linux and in Claude Code; skill.md is not found.' },
  FM010: { group: 'frontmatter', severity: 'warn', title: 'Value a strict YAML parser may reject', why: 'Our parser is lenient; real YAML is not. An unquoted ": " or a leading indicator character breaks parsing and the skill silently fails to load.' },
  // ---------------------------------------------------------------- triggers
  TRG001: { group: 'trigger', severity: 'warn', title: 'Description too short to route on', why: 'Under 12 words rarely says both what the skill does and when to use it.' },
  TRG002: { group: 'trigger', severity: 'warn', title: 'Description has no "when to use" cue', why: 'Anthropic authoring guidance: say what the skill does and when to use it ("Use when ...").' },
  TRG003: { group: 'trigger', severity: 'warn', title: 'Description is vague', why: 'Filler like "helps with", "various", "stuff", "and more" gives the model nothing specific to match.' },
  TRG004: { group: 'trigger', severity: 'warn', title: 'Description claims universal scope', why: '"Any task", "always use", "everything" make the skill fire where it does not belong and crowd out narrower skills.' },
  TRG005: { group: 'trigger', severity: 'warn', title: 'Description overlaps another skill', why: 'Two skills with near-identical trigger vocabulary compete; the model picks one unpredictably.' },
  TRG006: { group: 'trigger', severity: 'info', title: 'Description in first or second person', why: 'Anthropic authoring guidance: write descriptions in the third person; the text is injected into the system prompt.' },
  TRG007: { group: 'trigger', severity: 'warn', title: 'Same name used by another skill', why: 'Two skills named alike cannot be installed side by side; one shadows the other.' },
  // ---------------------------------------------------------------- size
  SIZE001: { group: 'size', severity: 'warn', title: 'SKILL.md body over 500 lines', why: 'Anthropic guidance: keep the SKILL.md body under 500 lines and move depth into referenced files.' },
  SIZE002: { group: 'size', severity: 'warn', title: 'SKILL.md over ~5,000 tokens', why: 'The whole body loads on every trigger. Estimated as characters / 4.' },
  SIZE003: { group: 'size', severity: 'info', title: 'Long body with no supporting files', why: 'Progressive disclosure: a body over 300 lines in a folder with no references/, scripts/ or other files loads everything on every trigger.' },
  SIZE004: { group: 'size', severity: 'info', title: 'Long reference file without a contents list', why: 'Anthropic guidance: a reference file over 100 lines should open with a table of contents so a partial read still sees its scope.' },
  // ---------------------------------------------------------------- secrets
  SEC001: { group: 'secrets', severity: 'error', title: 'Credential-shaped token', why: 'Skills are copied between machines and published. Rotate the key, then remove it from history.' },
  // ---------------------------------------------------------------- references
  REF001: { group: 'references', severity: 'error', title: 'Broken relative link', why: 'A link the model follows to a file that does not exist wastes a turn and loses the guidance.' },
  REF002: { group: 'references', severity: 'warn', title: 'Mentioned bundled file does not exist', why: 'SKILL.md names a references/, scripts/, assets/ or templates/ path that is not in the skill folder.' },
  REF003: { group: 'references', severity: 'warn', title: 'Link leaves the skill folder', why: 'A skill is installed by copying its folder. A ../ link works in the repo and breaks after install.' },
  STR001: { group: 'references', severity: 'warn', title: 'Unclosed code fence', why: 'An odd number of ``` lines swallows the rest of the file into a code block.' },
};

const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const SPEC_KEYS = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
const CLAUDE_CODE_KEYS = new Set(['argument-hint', 'model', 'disable-model-invocation', 'user-invocable', 'context', 'agent', 'hooks', 'version', 'when_to_use', 'paths', 'effort', 'shell']);
const RESERVED = ['anthropic', 'claude'];

const TRIGGER_CUE = /\b(use (it |this |this skill |me )?(when|for|to|if|whenever|before|after|on|during)|when (claude|the (agent|model|assistant)) (needs|is|has|wants)|when (the )?(user|you|someone|asked|working|writing|building|designing|creating|reviewing|debugging)|trigger(s|ed)? (on|by|when)|triggers?( phrases?)?\s*[—:–-]|invoke (when|for)|for (requests|tasks|questions) (about|that|involving)|applies (when|to)|whenever|use (this |it )?(skill )?(proactively|automatically))\b/i;
const VAGUE = [/\bhelps? (you )?with\b/i, /\bvarious\b/i, /\bstuff\b/i, /\bmisc(ellaneous)?\b/i, /\bgeneral[- ]purpose\b/i, /\band more\b/i, /\betc\.?$/i, /\ba (helpful|useful) (skill|tool)\b/i];
const BROAD = [/\b(any|every|all) (task|tasks|request|requests|question|questions|project|projects|situation|situations)\b/i, /\balways (use|load|invoke|apply|trigger)\b/i, /\b(use|invoke|load) (it |this )?(for|on) everything\b/i, /\beverything\b/i, /\bwhatever the user\b/i, /\bin all cases\b/i];
const PERSON = /^(i |i'm |i can |we |you can |you should |use me\b|let me )/i;

// Credential patterns reused from packs/estate-guard/ci/estate-guard-scan.mjs so the
// two tools agree on what a secret looks like.
export const SECRET_PATTERNS = [
  /sk-ant-(?:api03-)?[A-Za-z0-9_-]{30,}/,
  /sk-proj-[A-Za-z0-9_-]{30,}/,
  /sk-or-v1-[0-9a-f]{40,}/,
  /\bghp_[A-Za-z0-9]{36}\b/, /\bgho_[A-Za-z0-9]{36}\b/, /\bghs_[A-Za-z0-9]{36}\b/,
  /github_pat_[A-Za-z0-9_]{60,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /xox[bpoa]-[0-9]{10,}-[0-9A-Za-z-]{10,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----\s*(?:\\n)?[A-Za-z0-9+/=]{40,}/,
  /\beyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{20,}/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bsbp_[a-f0-9]{40}\b/,
  /\bwhsec_[A-Za-z0-9]{24,}\b/,
  /\b(?:sk|rk)_live_[0-9a-zA-Z]{24,}\b/,
  /\blin_api_[A-Za-z0-9]{30,}\b/,
  /\bntn_[A-Za-z0-9]{40,}\b/,
  /\bre_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}\b/,
];
const SECRET_PLACEHOLDER = /(example|placeholder|redacted|xxxx|your[-_ ]|<[A-Z_]+>|\.\.\.|dummy|fake|sample|test[-_]?key|1234567890|AAAABBBB|ABCDEFGH)/i;
const TEXT_EXT = new Set(['.md', '.txt', '.py', '.js', '.mjs', '.cjs', '.ts', '.sh', '.bash', '.ps1', '.json', '.yaml', '.yml', '.toml', '.env', '.ini', '.cfg', '.html', '.xml', '.csv', '']);
const MAX_SCAN_BYTES = 1024 * 1024;

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const BUNDLED_RE = /(?<![\w./-])((?:references|scripts|assets|templates|examples)\/[A-Za-z0-9_][\w./-]*\.[A-Za-z0-9]{1,6})(?![\w/-])/g;

/**
 * CommonMark fence tracking: a fence closes only on the same character, at least
 * as long as the opener, with nothing after it. So a ``` example inside a ````
 * block stays inside. Returns, per line, whether it is fence or fenced content,
 * and whether a fence is still open at the end of the file.
 */
export function fenceMap(lines) {
  let open = null;
  const fenced = lines.map((ln) => {
    const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(ln);
    if (!open) {
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) { open = m[1]; return true; }
      return false;
    }
    if (m && m[1][0] === open[0] && m[1].length >= open.length && m[2].trim() === '') open = null;
    return true;
  });
  return { fenced, unclosed: open !== null };
}

/** Replace fenced code blocks with blank lines so line numbers survive. */
function proseOnly(text) {
  const lines = text.split('\n');
  const { fenced } = fenceMap(lines);
  return lines.map((ln, i) => (fenced[i] ? '' : ln.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length)))).join('\n');
}

/** Replace every credential-shaped match so reports never carry the value. */
export function redact(text) {
  if (typeof text !== 'string') return text;
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), '[REDACTED]');
  return out;
}

function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i += 1) if (text.charCodeAt(i) === 10) n += 1;
  return n;
}

export function listFiles(dir, out = [], base = dir, depth = 0) {
  if (depth > 6) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, out, base, depth + 1);
    else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

export function tokenize(text) {
  const STOP = new Set('a an and or the of to in on for with by from as at is are be this that it its use used using when whenever user users asks ask asked skill skills claude agent agents should can will into your you their them via any all such also not but only more most other than then these those which who what how why do does done make makes help helps need needs want wants task tasks work working including include includes e g eg etc like about over under before after during per one two new get set run runs file files based provide provides support supports'.split(' '));
  const words = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/);
  const out = new Set();
  for (let w of words) {
    if (w.length < 3 || STOP.has(w)) continue;
    w = w.replace(/(ing|ers|er|ed|es|s)$/, '');
    if (w.length >= 3) out.add(w);
  }
  return out;
}

export function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

/**
 * Check one skill folder in isolation. Cross-skill checks (TRG005, TRG007) run in
 * checkAcross() once every skill is loaded.
 */
export function checkSkill(skillDir, skillFileName = 'SKILL.md', rel = '.') {
  const findings = [];
  const add = (id, message, file = skillFileName, line) => findings.push({ id, severity: CHECKS[id].severity, message, file: rel === '.' ? file : `${rel}/${file}`, ...(line ? { line } : {}) });
  const skillPath = path.join(skillDir, skillFileName);
  const folder = path.basename(skillDir);
  const text = fs.readFileSync(skillPath, 'utf8');
  const meta = { name: '', description: '', folder, bodyLines: 0, tokens: Math.round(text.length / 4), files: 0 };

  if (skillFileName !== 'SKILL.md') add('FM009', `file is named ${skillFileName}; rename it to SKILL.md`);

  const fm = parseFrontmatter(text);
  if (!fm) {
    add('FM001', 'no YAML frontmatter block between --- lines at the top of the file', skillFileName, 1);
  } else {
    const { data } = fm;
    const name = data.name ?? '';
    const desc = data.description ?? '';
    meta.name = name;
    meta.description = desc;
    if (!name) add('FM002', 'frontmatter has no name');
    else {
      if (!NAME_RE.test(name) || name.length > 64 || name.endsWith('-') || name.includes('--')) add('FM003', `name "${name}" must be lowercase letters, digits and single hyphens, at most 64 characters`);
      if (name !== folder) add('FM004', `name "${name}" but folder is "${folder}"`);
      if (RESERVED.some((r) => name.split('-').includes(r))) add('FM008', `name "${name}" contains a reserved word`);
    }
    if (!desc) add('FM005', 'frontmatter has no description');
    else if (desc.length > 1024) add('FM006', `description is ${desc.length} characters`);
    const unknown = Object.keys(data).filter((k) => !SPEC_KEYS.has(k) && !CLAUDE_CODE_KEYS.has(k));
    if (unknown.length) add('FM007', `key(s) ${unknown.join(', ')} are not in the Agent Skills spec`);
    for (const r of fm.yamlRisks) add('FM010', `${r.key}: ${r.reason}`);

    if (desc) {
      const words = desc.split(/\s+/).filter(Boolean);
      if (words.length < 12) add('TRG001', `description is ${words.length} words`);
      if (!TRIGGER_CUE.test(desc)) add('TRG002', 'description never says when to use the skill (for example "Use when ...")');
      const vague = VAGUE.map((re) => desc.match(re)).filter(Boolean).map((m) => `"${m[0]}"`);
      if (vague.length) add('TRG003', `vague wording: ${vague.join(', ')}`);
      const broad = BROAD.map((re) => desc.match(re)).filter(Boolean).map((m) => `"${m[0]}"`);
      if (broad.length) add('TRG004', `universal scope: ${broad.join(', ')}`);
      if (PERSON.test(desc.trim())) add('TRG006', 'starts in first or second person');
    }

    const bodyLines = fm.body.split('\n').length;
    meta.bodyLines = bodyLines;
    if (bodyLines > 500) add('SIZE001', `body is ${bodyLines} lines`);
  }
  if (meta.tokens > 5000) add('SIZE002', `about ${meta.tokens} tokens`);

  // ------------------------------------------------------- folder-wide scans
  const files = listFiles(skillDir);
  meta.files = files.length;
  const others = files.filter((f) => f !== skillFileName);
  const prose = proseOnly(text);
  if (fm && meta.bodyLines > 300 && others.length === 0) add('SIZE003', `body is ${meta.bodyLines} lines and the folder holds no other files`);

  for (const f of files) {
    const full = path.join(skillDir, f);
    const ext = path.extname(f).toLowerCase();
    if (!TEXT_EXT.has(ext)) continue;
    let content;
    try {
      if (fs.statSync(full).size > MAX_SCAN_BYTES) continue;
      content = fs.readFileSync(full, 'utf8');
    } catch { continue; }
    const lines = content.split('\n');
    lines.forEach((ln, i) => {
      for (const re of SECRET_PATTERNS) {
        const m = ln.match(re);
        if (m && !SECRET_PLACEHOLDER.test(m[0])) { add('SEC001', `matches ${re.source.slice(0, 24)}... (value not shown)`, f, i + 1); break; }
      }
    });
    if (ext !== '.md') continue;

    // Fences
    if (fenceMap(lines).unclosed) add('STR001', 'a code fence opens and never closes', f);

    // Long reference without a contents list
    if (f !== skillFileName && lines.length > 100 && !/^#{1,3}\s*(table of )?contents\b/im.test(content) && !/^\s*[-*]\s*\[[^\]]+\]\(#/m.test(content)) {
      add('SIZE004', `${lines.length} lines and no contents list`, f);
    }

    // Links
    const fileProse = f === skillFileName ? prose : proseOnly(content);
    for (const m of fileProse.matchAll(LINK_RE)) {
      const target = m[1];
      if (/^(https?:|mailto:|#|\/|data:|tel:|[a-z]+:)/i.test(target)) continue;
      let clean;
      try { clean = decodeURIComponent(target.split('#')[0].split('?')[0]); } catch { clean = target.split('#')[0]; }
      if (!clean) continue;
      const resolved = path.resolve(path.dirname(full), clean);
      const inside = resolved === skillDir || resolved.startsWith(skillDir + path.sep);
      const line = lineOf(fileProse, m.index);
      if (!fs.existsSync(resolved)) add('REF001', `link to ${target} does not resolve`, f, line);
      else if (!inside) add('REF003', `link to ${target} points outside the skill folder`, f, line);
    }
  }

  // Bundled-path mentions in SKILL.md prose and inline code (not fenced blocks:
  // commands there usually refer to the user's project, not the skill).
  const seen = new Set();
  const skillLines = text.split('\n');
  const { fenced: skillFenced } = fenceMap(skillLines);
  skillLines.forEach((ln, i) => {
    if (skillFenced[i]) return;
    for (const m of ln.matchAll(BUNDLED_RE)) {
      const p = m[1].replace(/[.,;:]+$/, '');
      if (seen.has(p)) continue;
      seen.add(p);
      if (!fs.existsSync(path.join(skillDir, p))) add('REF002', `mentions ${p}, which is not in the skill folder`, skillFileName, i + 1);
    }
  });
  return { meta, findings };
}

/** Cross-skill checks: duplicate names and overlapping trigger vocabulary. */
export function checkAcross(skills, { overlapThreshold = 0.5, minTokens = 6 } = {}) {
  const byName = new Map();
  for (const s of skills) {
    if (!s.meta.name) continue;
    if (!byName.has(s.meta.name)) byName.set(s.meta.name, []);
    byName.get(s.meta.name).push(s);
  }
  for (const [name, group] of byName) {
    if (group.length < 2) continue;
    for (const s of group) {
      const others = group.filter((o) => o !== s).map((o) => o.rel);
      s.findings.push({ id: 'TRG007', severity: CHECKS.TRG007.severity, message: `name "${name}" also used by ${others.join(', ')}`, file: `${s.rel}/SKILL.md` });
    }
  }
  const toks = skills.map((s) => tokenize(s.meta.description || ''));
  for (let i = 0; i < skills.length; i += 1) {
    for (let j = i + 1; j < skills.length; j += 1) {
      const a = skills[i]; const b = skills[j];
      if (!a.meta.name || a.meta.name === b.meta.name) continue;
      if (toks[i].size < minTokens || toks[j].size < minTokens) continue;
      const score = jaccard(toks[i], toks[j]);
      if (score < overlapThreshold) continue;
      const pct = Math.round(score * 100);
      a.findings.push({ id: 'TRG005', severity: CHECKS.TRG005.severity, message: `description shares ${pct}% of its trigger words with ${b.rel}`, file: `${a.rel}/SKILL.md`, peer: b.rel, score });
      b.findings.push({ id: 'TRG005', severity: CHECKS.TRG005.severity, message: `description shares ${pct}% of its trigger words with ${a.rel}`, file: `${b.rel}/SKILL.md`, peer: a.rel, score });
    }
  }
}
