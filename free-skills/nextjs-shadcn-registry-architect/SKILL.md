---
name: nextjs-shadcn-registry-architect
description: "Architect, validate, and serve decentralized shadcn Registry v2 manifests (/r/registry.json and /r/<item>.json) on Next.js 16 App Router for single-command npx shadcn@latest add distribution. Use when publishing custom UI components, blocks, hooks, CSS token themes, or agent-installable design systems via a self-hosted shadcn registry."
license: MIT
metadata:
  version: "1.0.0"
---

# Next.js shadcn registry architect

Publish a self-hosted, version-controlled `shadcn` Registry v2 on Next.js 16 App Router so developers and coding agents install your components, multi-file blocks, hooks, and CSS variable themes in one deterministic CLI call (`npx shadcn@latest add https://<domain>/r/<item>.json` or namespaced `@brand/<item>`).

## Trigger boundaries

- **Activate when**: building `/r/registry.json` and `/r/[name]/route.ts` endpoints, authoring `registry:block` or `registry:ui` item manifests, configuring `@namespace` registries in `components.json`, embedding source files safely at build time, or preventing path-traversal targets in custom registry payloads.
- **Do not activate when**: installing stock `shadcn/ui` buttons into an app without publishing a registry, or writing generic npm library tarballs.

## Registry v2 contract

A decentralized registry exposes two JSON surfaces adhering to the upstream `shadcn/ui` schema:

1. **Root index (`/r/registry.json`)**: declares `$schema` (`https://ui.shadcn.com/schema/registry.json`), `name`, `homepage`, and `items[]` metadata summaries.
2. **Item payload (`/r/<name>.json`)**: declares `$schema` (`https://ui.shadcn.com/schema/registry-item.json`), `name`, `type`, `title`, `description`, `dependencies` (npm packages with pinned ranges), `registryDependencies` (stock primitives like `"dialog"` or full URLs to sibling items), `files[]` (including inline `content`), `cssVars` (`theme`, `light`, `dark`), and `docs`.

### Supported item types

| Registry item type | Intended payload | Target resolution rule |
|---|---|---|
| `registry:ui` | Single reusable primitive | Resolves via consumer `aliases.ui` |
| `registry:component` | Composed feature component | Resolves via consumer `aliases.components` |
| `registry:block` | Multi-file page/section slice | Explicit `target` paths under `app/` or `components/` |
| `registry:hook` | Client state or media hook | Resolves via consumer `aliases.hooks` |
| `registry:lib` | Shared utility or validator | Resolves via consumer `aliases.lib` |
| `registry:theme` / `registry:style` | Design token CSS variables | Merges `cssVars.light` and `cssVars.dark` into CSS root |

## Next.js 16 App Router implementation

### 1. Precompile source artifacts at build time

Serverless deployments (Vercel Fluid Compute and Cloudflare Workers) only bundle traced imports. Never read `src/registry/...` dynamically via `fs.readFile` inside an un-traced runtime handler unless precompiled into a deterministic JSON manifest during `prebuild`.

```typescript
// scripts/build-registry.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, normalize } from 'node:path';

const ITEMS = [
  {
    name: 'diagnostic-scorecard',
    type: 'registry:block',
    title: 'Agent readiness scorecard',
    description: 'Accessible six-pillar readiness scorecard with reduced-motion parity.',
    dependencies: ['lucide-react', 'zod'],
    registryDependencies: ['card', 'badge'],
    files: [
      {
        src: 'registry/default/blocks/diagnostic-scorecard/scorecard.tsx',
        path: 'blocks/diagnostic-scorecard/scorecard.tsx',
        type: 'registry:component',
      },
      {
        src: 'registry/default/blocks/diagnostic-scorecard/schema.ts',
        path: 'blocks/diagnostic-scorecard/schema.ts',
        type: 'registry:lib',
      },
    ],
    cssVars: {
      light: { 'score-pass': '152 69% 31%', 'score-warn': '38 92% 50%' },
      dark: { 'score-pass': '150 60% 48%', 'score-warn': '42 96% 58%' },
    },
  },
];

function assertSafeRelativePath(targetPath) {
  const clean = normalize(targetPath).replace(/\\/g, '/');
  if (clean.startsWith('/') || clean.startsWith('../') || clean.includes('/../') || clean.includes('.env')) {
    throw new Error(`Unsafe registry file path refused: ${targetPath}`);
  }
  return clean;
}

mkdirSync('public/r', { recursive: true });

const indexItems = [];
for (const item of ITEMS) {
  const hydratedFiles = item.files.map((f) => ({
    path: assertSafeRelativePath(f.path),
    type: f.type,
    ...(f.target ? { target: assertSafeRelativePath(f.target) } : {}),
    content: readFileSync(join(process.cwd(), f.src), 'utf8'),
  }));

  const payload = {
    $schema: 'https://ui.shadcn.com/schema/registry-item.json',
    name: item.name,
    type: item.type,
    title: item.title,
    description: item.description,
    dependencies: item.dependencies,
    registryDependencies: item.registryDependencies,
    files: hydratedFiles,
    cssVars: item.cssVars,
  };

  writeFileSync(`public/r/${item.name}.json`, JSON.stringify(payload, null, 2) + '\n');
  indexItems.push({ ...payload, files: hydratedFiles.map(({ content: _c, ...meta }) => meta) });
}

writeFileSync(
  'public/r/registry.json',
  JSON.stringify(
    {
      $schema: 'https://ui.shadcn.com/schema/registry.json',
      name: 'acme-ui',
      homepage: 'https://ui.example.com',
      items: indexItems,
    },
    null,
    2
  ) + '\n'
);
```

### 2. Dynamic route handler for authenticated or gated registries

When serving private or entitlement-gated items (such as paid design blocks unlocked via BYOK license headers), remember that in **Next.js 16 `params` is always a `Promise`**. Always return `Cache-Control: private, no-store` and `Vary: Authorization` for private or entitlement-gated items, reserving `public, max-age=300, s-maxage=3600` strictly for unauthenticated public registry payloads:

```typescript
// app/r/[item]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getPrecompiledRegistryItem, verifyEntitlement } from '@/lib/registry-store';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ item: string }> }
) {
  const { item } = await params;
  const slug = item.replace(/\.json$/, '');

  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    return NextResponse.json({ error: 'Invalid item slug' }, { status: 400 });
  }

  const entry = await getPrecompiledRegistryItem(slug);
  if (!entry) {
    return NextResponse.json({ error: 'Registry item not found' }, { status: 404 });
  }

  if (entry.requiresEntitlement) {
    const authorized = await verifyEntitlement(request.headers.get('authorization'), slug);
    if (!authorized) {
      return NextResponse.json(
        { error: 'Valid license entitlement required' },
        {
          status: 401,
          headers: {
            'Cache-Control': 'private, no-store',
            Vary: 'Authorization',
          },
        }
      );
    }

    return NextResponse.json(entry.payload, {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store',
        Vary: 'Authorization',
      },
    });
  }

  return NextResponse.json(entry.payload, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
```

### 3. Namespace configuration for consumers

Publish a `components.json` snippet in your registry docs so teams and agents can install by short alias (`npx shadcn@latest add @acme/diagnostic-scorecard`):

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "registries": {
    "@acme": "https://ui.example.com/r/{name}.json"
  }
}
```

Note that the URL template **must** include the literal `{name}` placeholder or `shadcn` Zod config validation rejects the namespace.

## Failure modes to block

1. **Path traversal or dotfile targets**: never emit `target` values pointing to `../`, `.env`, `.github/workflows/`, or `package.json`. Upstream `is-safe-target` checks block traversal, and your build script must fail closed first.
2. **Hardcoded `@/` import assumptions**: rewrite internal registry imports (`@/registry/default/ui/card` -> `@/components/ui/card`) during `build-registry.mjs` so the consumer's `components.json` aliases rewrite cleanly.
3. **Synchronous `params.item` in Next.js 16**: compiles locally without TypeScript errors if untyped, then `404`s every production CLI fetch. Always `await params`.
4. **Unpinned peer dependencies**: if an item imports `framer-motion` or `@radix-ui/react-dialog`, declare it in `dependencies` so fresh repositories compile immediately after `shadcn add`.

## Verification

Execute [`references/checklist.md`](references/checklist.md) and test installation into a clean temporary Next.js project using `npx shadcn@latest add --dry-run` before publishing.

Built on SIP.
