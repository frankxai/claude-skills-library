import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { evaluateBrandLanguage } from "../scripts/evaluate-brand-language.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = JSON.parse(fs.readFileSync(path.join(here, "..", "evals", "visionaries-fixtures.json"), "utf8"));

test("fixture dataset contains at least 20 real cases covering all brands and levels", () => {
  assert.ok(fixtures.length >= 20, `expected >=20 fixtures, got ${fixtures.length}`);
  const brands = new Set(fixtures.map((f) => f.brand));
  for (const b of ["sis", "academy", "frankx", "arcanea", "gencreator", "agentic-income", "rova"]) {
    assert.ok(brands.has(b), `missing brand fixture: ${b}`);
  }
});

for (const fx of fixtures) {
  test(`fixture ${fx.id} (${fx.brand}/${fx.level}): ${fx.note}`, () => {
    const res = evaluateBrandLanguage({ text: fx.text, brand: fx.brand, level: fx.level });
    assert.equal(res.ok, fx.expectOk, `unexpected ok=${res.ok}; fails=${JSON.stringify(res.hardFails)}`);
    if (fx.expectRule) {
      assert.ok(
        res.hardFails.some((h) => h.id === fx.expectRule),
        `expected rule ${fx.expectRule}, got ${res.hardFails.map((h) => h.id).join(", ")}`
      );
    }
  });
}

test("prosody detector warns on >24-word clause without break and 3-fragment triplets", () => {
  const longRunOn = evaluateBrandLanguage({
    text: "Our AI engineering platform coordinates multiple coding agents seamlessly across distributed developer environments while preserving every single architectural decision made during long overnight autonomous runs without dropping context.",
    brand: "sis",
    level: "offer",
  });
  assert.ok(longRunOn.warnings.some((w) => w.id === "long-breath-unit"));
  assert.ok(longRunOn.warnings.some((w) => w.id === "canned-word"));

  const triplet = evaluateBrandLanguage({
    text: "AI systems ship. Agents collaborate. Humans lead. Build your verified coding workflow today.",
    brand: "sis",
    level: "offer",
  });
  assert.ok(triplet.warnings.some((w) => w.id === "fragment-triplet"));
});

test("CLI exits with status 2 when --input file does not exist", () => {
  const cliPath = path.resolve(here, "..", "scripts", "evaluate-brand-language.mjs");
  const proc = spawnSync(process.execPath, [cliPath, "--input", "missing-ai-draft.md", "--brand", "sis", "--level", "offer"], { encoding: "utf8" });
  assert.equal(proc.status, 2, `expected exit 2, got ${proc.status}: ${proc.stdout} ${proc.stderr}`);
  assert.match(proc.stderr, /not found/i);
});

test("templates and workflow files exist and carry zero local paths", () => {
  const root = path.resolve(here, "..");
  const expectedFiles = [
    "templates/positioning-and-offer-canvas.template.md",
    "templates/sourced-page-sheet.template.md",
    "templates/spoken-narrative-and-manifesto.template.md",
    "templates/facilitator-capability-lab.template.md",
    "workflows/visionaries-editorial-pipeline.md",
  ];
  for (const rel of expectedFiles) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `missing ${rel}`);
    const body = fs.readFileSync(full, "utf8");
    assert.doesNotMatch(body, /C:[/\\]Users[/\\]frank/i, `${rel} leaks local path`);
  }
});
