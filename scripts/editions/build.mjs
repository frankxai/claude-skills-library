#!/usr/bin/env node
// Build runtime editions from the catalog.
// One catalog, many thin distributions. Nothing in dist/ is hand-edited.
//
//   node scripts/editions/build.mjs            # build every edition
//   node scripts/editions/build.mjs codex      # build one
//
// Every edition is a complete git repo body: skills/, runtime/, manifest.json,
// scripts/verify.mjs, .github/workflows/drift.yml, README.md, LICENSE.

import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const DIST = path.join(ROOT, "dist", "editions");
const EDITIONS = path.join(ROOT, "editions");

const SKILL_ROOTS = ["free-skills", "absorbed", "template"];
const SKIP_DIRS = new Set([
  ".git", "node_modules", "dist", "docs", "e2e", "tests", "quality",
  "assets", "catalog", "packs", "runtimes", "scripts", "registries", "spec",
]);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    const hasSkill = await stat(path.join(full, "SKILL.md")).then(() => true).catch(() => false);
    if (hasSkill) {
      out.push(full);
      continue;
    }
    await walk(full, out);
  }
  return out;
}

function parseFrontmatter(text) {
  if (!text.startsWith("---")) return {};
  const end = text.indexOf("\n---", 3);
  if (end === -1) return {};
  const block = text.slice(3, end).split(/\r?\n/);
  const meta = {};
  let key = null;
  for (const raw of block) {
    if (!raw.trim()) continue;
    const m = raw.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) {
      key = m[1];
      meta[key] = m[2].replace(/^["']|["']$/g, "").trim();
    } else if (key && /^\s+/.test(raw)) {
      meta[key] = `${meta[key]} ${raw.trim()}`.trim();
    }
  }
  return meta;
}

async function indexCatalog() {
  const skills = new Map();
  for (const rootName of SKILL_ROOTS) {
    const dirs = await walk(path.join(ROOT, rootName));
    for (const dir of dirs) {
      const text = await readFile(path.join(dir, "SKILL.md"), "utf8");
      const meta = parseFrontmatter(text);
      const name = meta.name || path.basename(dir);
      if (!name) continue;
      if (skills.has(name)) {
        const prev = skills.get(name);
        // Shallowest path wins, mirroring ops/skill-authority.json.
        if (dir.split(path.sep).length >= prev.dir.split(path.sep).length) continue;
      }
      skills.set(name, {
        name,
        description: (meta.description || "").replace(/\s+/g, " ").trim(),
        version: meta.version || "0.0.0",
        license: meta.license || "",
        dir,
        rel: path.relative(ROOT, dir).split(path.sep).join("/"),
      });
    }
  }
  return skills;
}

async function hashTree(dir) {
  const files = [];
  async function rec(d, prefix) {
    const entries = await readdir(d, { withFileTypes: true });
    for (const e of entries) {
      if (e.name === ".git" || e.name === "node_modules") continue;
      const full = path.join(d, e.name);
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) await rec(full, rel);
      else {
        const buf = await readFile(full);
        files.push({ path: rel, sha256: createHash("sha256").update(buf).digest("hex"), bytes: buf.length });
      }
    }
  }
  await rec(dir, "");
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

function installBlock(cfg) {
  if (cfg.runtime === "claude") {
    return [
      "```text",
      `/plugin marketplace add ${cfg.owner}/${cfg.repo}`,
      `/plugin install ${cfg.repo}@${cfg.repo}`,
      "```",
    ].join("\n");
  }
  if (cfg.runtime === "codex") {
    return [
      "```bash",
      `git clone https://github.com/${cfg.owner}/${cfg.repo}.git ~/.codex/${cfg.repo}`,
      `cp -r ~/.codex/${cfg.repo}/skills/* ~/.codex/skills/`,
      "```",
      "",
      `Copy \`runtime/AGENTS.md\` into a project as \`AGENTS.md\`, or merge it into the one you have. Then start a session with \`codex --profile review\` for read-only work.`,
    ].join("\n");
  }
  if (cfg.runtime === "antigravity" || cfg.runtime === "gemini") {
    return [
      "```bash",
      `git clone https://github.com/${cfg.owner}/${cfg.repo}.git ~/.gemini/${cfg.repo}`,
      `cp -r ~/.gemini/${cfg.repo}/skills/* ~/.gemini/skills/`,
      "```",
      "",
      "Copy `runtime/mcp.json` into your Antigravity MCP configuration and `runtime/AGENTS.md` into the workspace.",
    ].join("\n");
  }
  if (cfg.runtime === "grok") {
    return [
      "```bash",
      `git clone https://github.com/${cfg.owner}/${cfg.repo}.git ~/.grok/${cfg.repo}`,
      `cp -r ~/.grok/${cfg.repo}/skills/* ~/.grok/skills/`,
      "```",
      "",
      "Load `runtime/GROK.md` as the session contract.",
    ].join("\n");
  }
  if (cfg.runtime === "hermes") {
    return [
      "```bash",
      `git clone https://github.com/${cfg.owner}/${cfg.repo}.git ~/.hermes/${cfg.repo}`,
      `cp -r ~/.hermes/${cfg.repo}/skills/* ~/.hermes/skills/`,
      "```",
      "",
      "Merge `runtime/config.yaml` into `AppData/Local/hermes/config.yaml`.",
    ].join("\n");
  }
  if (cfg.runtime === "opencode") {
    return [
      "```bash",
      `git clone https://github.com/${cfg.owner}/${cfg.repo}.git ~/.config/opencode/${cfg.repo}`,
      `cp -r ~/.config/opencode/${cfg.repo}/skills/* ~/.config/opencode/skills/`,
      "```",
      "",
      "Merge `runtime/opencode.json` into your config.",
    ].join("\n");
  }
  return "";
}

function readme(cfg, skills, manifest) {
  const rows = skills
    .map((s) => `| \`${s.name}\` | \`${s.source}\` | ${oneLine(s.description, 104)} |`)
    .join("\n");
  return `# ${cfg.title}

${cfg.description}

${cfg.differentiator}

## Install

${installBlock(cfg)}

Nothing here is hand-edited. \`skills/\` is copied from
[\`${cfg.owner}/claude-skills-library\`](https://github.com/${cfg.owner}/claude-skills-library)
at \`${manifest.catalog.commit}\`, and \`scripts/verify.mjs\` fails when a file drifts.

## What this edition adds

${cfg.adds.map((a) => `- ${a}`).join("\n")}

## Skills (${skills.length})

| Skill | Source | What it does |
|---|---|---|
${rows}

## Verify

\`\`\`bash
node scripts/verify.mjs
\`\`\`

Exit 1 means a skill file was edited locally or a file is missing. Fix the source in the
catalog, rebuild, and commit. Do not patch \`skills/\` in place.

## Provenance

- Catalog: \`${cfg.owner}/claude-skills-library\` at \`${manifest.catalog.commit}\` (${manifest.catalog.date})
- License: MIT for this edition. Each skill carries its own notice in \`THIRD_PARTY_NOTICES.md\`.
- Builder: \`scripts/editions/build.mjs\` in the catalog.
`;
}

function oneLine(s, n) {
  const t = (s || "").replace(/\s+/g, " ").replace(/\|/g, "/").trim();
  return t.length > n ? `${t.slice(0, n - 3)}...` : t;
}

const VERIFY = `#!/usr/bin/env node
// Fail when the edition differs from its manifest.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const problems = [];

for (const skill of manifest.skills) {
  for (const file of skill.files) {
    const full = path.join(root, "skills", skill.name, file.path);
    let buf;
    try {
      buf = await readFile(full);
    } catch {
      problems.push("missing: " + path.relative(root, full));
      continue;
    }
    const sha = createHash("sha256").update(buf).digest("hex");
    if (sha !== file.sha256) problems.push("changed: " + path.relative(root, full));
  }
}

const onDisk = await readdir(path.join(root, "skills"), { withFileTypes: true }).catch(() => []);
for (const e of onDisk) {
  if (!e.isDirectory()) continue;
  if (!manifest.skills.some((s) => s.name === e.name)) problems.push("unlisted skill: " + e.name);
}

if (problems.length) {
  console.error("drift detected:\\n" + problems.map((p) => "  " + p).join("\\n"));
  process.exit(1);
}
console.log("ok: " + manifest.skills.length + " skills match manifest.json");
`;

const DRIFT_WF = `name: drift

on:
  push:
    branches: [main]
  schedule:
    - cron: "17 6 * * 1"

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: node scripts/verify.mjs
`;

async function buildOne(cfgName, cfg, catalog) {
  const outDir = path.join(DIST, cfg.repo);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const wanted = cfg.skills === "*" ? [...catalog.keys()] : cfg.skills;
  const missing = wanted.filter((n) => !catalog.has(n));
  if (missing.length) {
    throw new Error(`[${cfgName}] unknown skills: ${missing.join(", ")}`);
  }

  const skills = [];
  for (const name of [...wanted].sort()) {
    const s = catalog.get(name);
    const dest = path.join(outDir, "skills", name);
    await cp(s.dir, dest, { recursive: true, filter: (src) => !src.includes("node_modules") });
    const files = await hashTree(dest);
    skills.push({ name, version: s.version, source: s.rel, description: s.description, files });
  }

  if (cfg.runtimeDir) {
    await cp(path.join(ROOT, cfg.runtimeDir), path.join(outDir, "runtime"), { recursive: true });
  }

  const commit = process.env.CATALOG_COMMIT || "HEAD";
  const date = process.env.CATALOG_DATE || new Date().toISOString().slice(0, 10);
  const manifest = {
    schema: "starlight.runtime-edition/1",
    edition: cfgName,
    runtime: cfg.runtime,
    repo: `${cfg.owner}/${cfg.repo}`,
    installPath: cfg.installPath,
    catalog: { repo: `${cfg.owner}/claude-skills-library`, commit, date },
    totals: {
      skills: skills.length,
      files: skills.reduce((n, s) => n + s.files.length, 0),
      bytes: skills.reduce((n, s) => n + s.files.reduce((m, f) => m + f.bytes, 0), 0),
    },
    skills: skills.map(({ description, ...rest }) => rest),
  };

  await mkdir(path.join(outDir, "scripts"), { recursive: true });
  await writeFile(path.join(outDir, "scripts", "verify.mjs"), VERIFY, "utf8");
  await mkdir(path.join(outDir, ".github", "workflows"), { recursive: true });
  await writeFile(path.join(outDir, ".github", "workflows", "drift.yml"), DRIFT_WF, "utf8");
  await writeFile(path.join(outDir, "README.md"), readme(cfg, skills, manifest), "utf8");
  await writeFile(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await cp(path.join(ROOT, "LICENSE"), path.join(outDir, "LICENSE"));
  await writeFile(path.join(outDir, ".gitignore"), "node_modules/\n.DS_Store\n", "utf8");
  await writeFile(
    path.join(outDir, "THIRD_PARTY_NOTICES.md"),
    `# Third-party notices\n\nSkills are copied from ${cfg.owner}/claude-skills-library at ${commit}.\nAbsorbed skills carry their upstream credit inside the skill folder and in the catalog's ABSORBED.md.\nThe catalog's THIRD_PARTY_NOTICES.md is the authoritative list.\n`,
    "utf8"
  );

  return manifest;
}

async function main() {
  const only = process.argv[2];
  const catalog = await indexCatalog();
  if (!catalog.size) throw new Error("no skills found in free-skills/, absorbed/ or template/");

  const files = (await readdir(EDITIONS)).filter((f) => f.endsWith(".json")).sort();
  const built = [];
  for (const file of files) {
    const cfgName = path.basename(file, ".json");
    if (only && only !== cfgName) continue;
    const cfg = JSON.parse(await readFile(path.join(EDITIONS, file), "utf8"));
    const manifest = await buildOne(cfgName, cfg, catalog);
    built.push({
      edition: cfgName,
      repo: manifest.repo,
      skills: manifest.totals.skills,
      files: manifest.totals.files,
      bytes: manifest.totals.bytes,
    });
    console.log(`built ${cfgName}: ${manifest.totals.skills} skills, ${manifest.totals.files} files`);
  }

  await mkdir(DIST, { recursive: true });
  await writeFile(
    path.join(DIST, "index.json"),
    `${JSON.stringify({ schema: "starlight.edition-index/1", generatedAt: new Date().toISOString(), catalogSkills: catalog.size, editions: built }, null, 2)}\n`,
    "utf8"
  );
  console.log(`catalog index: ${catalog.size} skills; editions: ${built.length}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
