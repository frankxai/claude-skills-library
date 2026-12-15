# Editions

One JSON file per runtime edition. `scripts/editions/build.mjs` reads these and writes
a complete repository body to `dist/editions/<repo>/`.

## What an edition may contain

- `skills`: skill names resolved from `free-skills/`, `absorbed/` or `template/`. An
  unknown name fails the build on purpose.
- `runtimeDir`: a folder copied to `runtime/` in the output. Runtime config, contracts
  and profiles live there, never inline in JSON.
- Wording: `title`, `description` (under 160 characters), `differentiator`, `adds`.

## What an edition may never contain

- A hand-edited skill. Skills are copied and hashed from the catalog.
- A second source of truth for a skill name. The catalog owns names.
- A runtime config that cannot be merged by a human in under a minute.

## Build

```bash
CATALOG_COMMIT=$(git rev-parse --short HEAD) node scripts/editions/build.mjs
node scripts/editions/build.mjs codex
```

Output is deterministic apart from `generatedAt`. Commit the generator and the config,
not the output.
