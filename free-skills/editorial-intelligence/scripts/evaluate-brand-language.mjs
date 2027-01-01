#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VALID_BRANDS = new Set(["sis", "academy", "frankx", "arcanea", "gencreator", "agentic-income", "rova"]);
const VALID_LEVELS = new Set(["offer", "category", "belief", "mechanism"]);

const EXPLICIT_AI_RE = /\b(?:ai|artificial intelligence|llms?|multi-agent|agentic|mcp|claude(?:\s+code)?|codex|cursor|gemini(?:\s+cli)?|chatgpt|gpt-\d[\w.-]*|opencode|hermes|grok|promptfoo|language\s+models?|generative\s+ai)\b|\b(?:ai|coding|llm|autonomous|byok|cross-vendor|second-vendor|multi-vendor)\s+(?:agents?|models?|workflows?|tools?|drills?|studios?|teams?)\b|\bprompt\s+(?:patterns?|engineering|evals?)\b/i;

const HARD_FAIL_RULES = [
  { id: "negative-parallelism-slogan", re: /\b(?:a|an|the)\s+[A-Za-z][A-Za-z -]{1,65},\s*not\s+(?:a|an|the)\b/i, msg: "Rhetorical noun-equation contrast (X, not Y)." },
  { id: "not-x-but-y", re: /\b(?:is|are|was|were)\s+not\s+(?:just|only|merely)\b|\bnot\s+just\b|\bmore\s+than\s+just\b/i, msg: "Formulaic not-just / more-than-just contrast." },
  { id: "isnt-its", re: /\b(?:this|that|it)\s+(?:isn['’]t|is not)\s+(?:a|an|the)\s+[^.!?]{1,120}[.;,]\s*(?:it['’]s|it is|this is|that is)\s+(?:a|an|the)\b/i, msg: "Formulaic correction reveal (It isn't X; it's Y)." },
  { id: "retired-promise", re: /\b(?:unlock(?:ing)? your (?:full |true )?potential|supercharge your productivity|ai[- ]powered solutions?|revolutioni[sz]e your|10x your|future[- ]?proof your(?:self|\s+\w+)|master(?:ing)? ai tools|automated passive income)\b/i, msg: "Retired stock promise; name the concrete result or tool." },
  { id: "generic-frame", re: /\b(?:in today['’]s fast-paced world|unlock the power of|take (?:it|your .{1,30}) to the next level|the possibilities are endless|imagine a world where|where .{1,35} meets .{1,35})\b/i, msg: "Generic AI/marketing opener." },
  { id: "banned-fiction-or-claim", re: /\b(?:salt gate|harbour bakery|climbing gym cancellation|kestrel kit|santa loop|santa verification gate|4%\s*flat|96%\s*margin|30-point anti-slop)\b/i, msg: "Banned fictional stand-in, fabricated gate, or false fee claim." },
  { id: "banned-gimmick", re: /\b(?:in one hour|take (?:a|one) (?:part|thing) out\.\s*see what breaks|build a world that remembers)\b/i, msg: "Founder-rejected headline, gimmick imperative, or brevity pitch." },
  { id: "stacked-caps", re: /\b[A-Z][A-Z0-9&-]{1,}(?:\s+[A-Z][A-Z0-9&-]{1,}){3,}\b/, msg: "All-caps public phrase; use sentence case." },
  { id: "false-endorsement-partner", re: /\b(?:oracle partner|endorsed by oracle|certified by openai|endorsed by anthropic|clinically proven)\b|\bguaranteed\s+(?:[\w-]+\s+){0,2}(?:income|roi|revenue|profit|returns?|earnings?|sales)\b/i, msg: "Unqualified endorsement, medical, or income/ROI guarantee claim." },
  { id: "private-repo-live-oss", re: /\bnpx\s+@frankxai\/arcanea-mcp\b|github\.com\/(?:starlight-intelligence|frankxai)\/starlight-kernel\b/i, msg: "Unpublished package install or private repository linked as live public OSS." },
];

const REVIEW_RULES = [
  { id: "canned-word", re: /\b(?:delve|tapestry|testament|pivotal|myriad|plethora|unleash|supercharge|vibrant|bolstered|seamlessly|game-changing|best-in-class|helper)\b/i, msg: "Stock AI word or banned term ('helper'); rewrite plainly." },
  { id: "vague-visionaries", re: /\b(?:family of visionaries|for visionaries like you|join fellow visionaries)\b/i, msg: "Self-congratulatory 'visionaries' framing; attach to a concrete capability or artifact." },
  { id: "formal-transition", re: /(?:^|[.!?]\s+)(?:furthermore|moreover|additionally|thus|hence)[,;:]/i, msg: "Stacked formal transition." },
];

const BRAND_BOUNDARY_RULES = {
  sis: [
    { id: "leak-arcanea-lore", re: /\b(?:arcanean?|guardians? of|ten gates|luminors?|akamoto|eldoria)\b/i, msg: "Arcanea lore leaked into Starlight Intelligence copy." },
    { id: "leak-memory-metaphor", re: /\bworlds?\s+that\s+remember\b/i, msg: "Rejected memory metaphor." },
  ],
  academy: [
    { id: "leak-arcanea-lore", re: /\b(?:arcanean?|guardians? of|luminors?|akamoto)\b/i, msg: "Arcanea lore leaked into Starlight Academy copy." },
    { id: "leak-passive-cert", re: /\b(?:certified master|guaranteed job|accredited degree)\b/i, msg: "Academy cannot certify mastery or accredited degrees from activity." },
  ],
  frankx: [
    { id: "leak-arcanea-lore", re: /\b(?:guardians? of|ten gates|luminors?|sanctuaries canon)\b/i, msg: "Arcanea/Sanctuaries mythic lore leaked into FrankX copy." },
    { id: "leak-oracle-current", re: /\b(?:currently at oracle|principal architect at oracle)\b/i, msg: "Frank left Oracle in June 2026; refer to Oracle only as past employment." },
  ],
  arcanea: [
    { id: "leak-enterprise-jargon", re: /\b(?:workers for platforms|sla uptime|soc\s*2|dpa compliance|enterprise governance)\b/i, msg: "Enterprise infrastructure jargon leaked into Arcanea creative copy." },
    { id: "leak-model-count-lead", re: /\b226\s+models\b/i, msg: "Do not lead Arcanea MCP with MUAPI's 226 model count; lead with Gemini TASTE scorer." },
  ],
  gencreator: [
    { id: "leak-dark-glass", re: /\b(?:orbital glass|deep cosmic|obsidian void|starlight cosmos)\b/i, msg: "Dark cosmic glass vocabulary leaked into GenCreator Territory B warm paper/ink identity." },
    { id: "leak-skool", re: /\bskool\.com\b/i, msg: "Skool is parked; communities are centralized on Circle." },
  ],
  "agentic-income": [
    { id: "leak-income-hype", re: /\b(?:make money while you sleep|financial freedom overnight|10k\/mo blueprint|mrr screenshot|passive[- ]income|effortless income|autopilot|quit your job)\b/i, msg: "Prohibited income-hype phrasing." },
    { id: "leak-dead-gumroad", re: /frankx\.gumroad\.com/i, msg: "Dead Gumroad storefront (404)." },
  ],
  rova: [
    { id: "leak-ai-in-rova", re: /\b(?:ai|artificial intelligence|agentic|multi-agent|coding agents?|llms?|machine learning|chatgpt|claude|codex|gemini|grok|mcp|prompts?|starlight|visionaries|arcanea)\b/i, msg: "Strictly keep AI, Starlight, Arcanea, and Visionaries terminology out of Rova hospitality copy." },
  ],
};

function countWords(text) {
  const m = text.match(/[A-Za-z0-9'-]+/g);
  return m ? m.length : 0;
}

function splitSentences(text) {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitBreathClauses(text) {
  return text
    .replace(/\s+/g, " ")
    .split(/[.!?;:\n]+|,\s+/)
    .map((c) => c.trim())
    .filter((c) => countWords(c) > 0);
}

function computeVariance(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
}

export function evaluateBrandLanguage({ text, brand, level }) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Input text must be a non-empty string.");
  }
  if (!VALID_BRANDS.has(brand)) {
    throw new Error(`Invalid brand "${brand}". Expected one of: ${[...VALID_BRANDS].join(", ")}`);
  }
  if (!VALID_LEVELS.has(level)) {
    throw new Error(`Invalid level "${level}". Expected one of: ${[...VALID_LEVELS].join(", ")}`);
  }

  const hardFails = [];
  const warnings = [];
  const words = text.match(/[A-Za-z0-9'-]+/g) || [];
  const wordCount = words.length;
  const first35 = words.slice(0, 35).join(" ");

  for (const rule of HARD_FAIL_RULES) {
    const match = text.match(rule.re);
    if (match) hardFails.push({ id: rule.id, match: match[0], message: rule.msg });
  }

  for (const rule of REVIEW_RULES) {
    const match = text.match(rule.re);
    if (match) warnings.push({ id: rule.id, match: match[0], message: rule.msg });
  }

  for (const rule of BRAND_BOUNDARY_RULES[brand] || []) {
    const match = text.match(rule.re);
    if (match) hardFails.push({ id: rule.id, match: match[0], message: rule.msg });
  }

  // Explicit-AI discovery check on Offer/Category for AI portfolio brands
  let explicitAiFound = true;
  if (brand !== "rova" && (level === "offer" || level === "category")) {
    explicitAiFound = EXPLICIT_AI_RE.test(first35);
    if (!explicitAiFound) {
      hardFails.push({
        id: "missing-explicit-ai",
        match: first35.slice(0, 80),
        message: `Explicit AI/agent/model term required in first 35 words on ${level} copy for brand "${brand}".`,
      });
    }
  }

  // Visionaries anti-ICP guard on offer/category copy
  if ((level === "offer" || level === "category") && /\bvisionaries\b/i.test(text)) {
    warnings.push({
      id: "visionaries-on-offer-surface",
      match: "visionaries",
      message: "Cultural label 'visionaries' on offer/category copy; verify it does not replace buyer role/ICP.",
    });
  }

  // Em-dash density check
  const emDashes = (text.match(/[—–]| -- /g) || []).length;
  if (emDashes > 1 && emDashes > wordCount / 100) {
    warnings.push({ id: "em-dash-density", match: `${emDashes} dashes`, message: `High em-dash count (${emDashes} in ${wordCount} words); replace with periods or commas.` });
  }

  // Bare percentage / multiplier evidence check
  const numClaims = text.match(/\b\d+(?:\.\d+)?%|\b\d+x\b/gi) || [];
  const hasEvidenceMarker = /\b(source|study|benchmark|measured|arxiv|doi|https?:\/\/|sample|n=|issues|tasks|202\d|tested|according to|rate|polar)\b/i.test(text);
  if (numClaims.length > 0 && !hasEvidenceMarker) {
    warnings.push({
      id: "unanchored-numeric-claim",
      match: numClaims.join(", "),
      message: "Percentage/multiplier claim lacks adjacent source, date, or condition marker.",
    });
  }

  // Spoken prosody & cadence metrics
  const sentences = splitSentences(text);
  const sentLengths = sentences.map(countWords);
  const meanSentenceWords = sentLengths.length ? Number((sentLengths.reduce((a, b) => a + b, 0) / sentLengths.length).toFixed(1)) : 0;
  const sentenceLengthStd = Number(Math.sqrt(computeVariance(sentLengths)).toFixed(1));
  const clauses = splitBreathClauses(text);
  const maxClauseWords = clauses.reduce((m, c) => Math.max(m, countWords(c)), 0);
  const longClauses = clauses.filter((c) => countWords(c) > 24).length;

  if (longClauses > 0) {
    warnings.push({
      id: "long-breath-unit",
      match: `${maxClauseWords} words`,
      message: `${longClauses} clause(s) exceed 24 words without a natural spoken pause.`,
    });
  }

  // Synthetic 3-fragment triplet check (3 consecutive <=4-word sentences)
  let shortRun = 0;
  for (const len of sentLengths) {
    if (len <= 4) {
      shortRun += 1;
      if (shortRun >= 3) {
        warnings.push({ id: "fragment-triplet", match: "3 short fragments", message: "Three consecutive <=4-word fragments read like synthetic slogan cadence." });
        break;
      }
    } else {
      shortRun = 0;
    }
  }

  return {
    ok: hardFails.length === 0,
    brand,
    level,
    metrics: {
      wordCount,
      sentenceCount: sentences.length,
      meanSentenceWords,
      sentenceLengthStd,
      maxClauseWords,
      longClauses,
      emDashes,
      explicitAiFound,
    },
    hardFails,
    warnings,
  };
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") out.json = true;
    else if (a.startsWith("--") && i + 1 < argv.length) {
      out[a.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if ((!args.input && args.text === undefined) || (args.input && args.text !== undefined) || !args.brand || !args.level) {
    console.error("Usage: node evaluate-brand-language.mjs (--input <existing-file> | --text <string>) --brand <id> --level <offer|category|belief|mechanism> [--json]");
    process.exit(2);
  }
  let text;
  if (args.input) {
    if (!fs.existsSync(args.input) || !fs.statSync(args.input).isFile()) {
      console.error(`ERROR: input file not found: ${args.input}`);
      process.exit(2);
    }
    text = fs.readFileSync(args.input, "utf8");
  } else {
    text = args.text;
  }
  const result = evaluateBrandLanguage({ text, brand: args.brand, level: args.level });
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`[${result.ok ? "PASS" : "FAIL"}] brand=${result.brand} level=${result.level} words=${result.metrics.wordCount} maxClause=${result.metrics.maxClauseWords} emDashes=${result.metrics.emDashes}`);
    for (const f of result.hardFails) console.log(`  HARD_FAIL ${f.id}: ${f.message} (${f.match})`);
    for (const w of result.warnings) console.log(`  WARN      ${w.id}: ${w.message} (${w.match})`);
  }
  process.exit(result.ok ? 0 : 1);
}
