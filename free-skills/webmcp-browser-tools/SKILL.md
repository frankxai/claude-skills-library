---
name: webmcp-browser-tools
description: "Register schema-validated document.modelContext (and navigator.modelContext fallback) WebMCP browser tools with fail-closed Doctrine-0 allow guardrails that block cookie and storage exfiltration, unauthorized checkout execution, and untrusted DOM prompt injection. Use when exposing client-side WebMCP tools to AI browsers, integrating modelContext.registerTool, or auditing browser-agent tool security."
license: MIT
metadata:
  version: "1.0.0"
---

# WebMCP browser tools

Expose structured, schema-validated WebMCP (`document.modelContext ?? navigator.modelContext`) tools inside web pages so AI-enabled browsers invoke explicit page capabilities instead of fragile screen-scraping—while enforcing fail-closed security boundaries against secret exfiltration, unauthorized spend, and indirect prompt injection.

## Trigger boundaries

- **Activate when**: registering or unregistering WebMCP tools (`document.modelContext ?? navigator.modelContext`, `registerTool`, `provideContext`), designing JSON Schema input validation for browser tools, wrapping WebMCP handlers in Doctrine-0 `allow` gates, or auditing a web app against indirect prompt injection via user-generated DOM content.
- **Do not activate when**: building backend stdio/HTTP MCP servers (`mcp-architecture`), static `/.well-known/mcp.json` discovery manifests (`agentic-web-readiness`), or headless internal React state stores (`vercel-ui-sdk-agent-bridge`).

## Threat model for in-page browser tools

Unlike server-side MCP, `document.modelContext` / `navigator.modelContext` executes inside the user's authenticated browser origin (`same-origin` privilege). Any naive tool wrapper turns an indirect prompt injection (for example, malicious instructions hidden inside a comment thread or product review) into an authenticated CSRF/XSS primitive unless four invariants hold:

1. **Zero ambient storage access**: tools never read or return `document.cookie`, `localStorage`, `sessionStorage`, `indexedDB`, or `Authorization` headers.
2. **Strict JSON Schema + runtime parsing**: browsers may pass unvalidated arguments from LLM tool calls; every `execute` handler re-parses inputs with Zod (`strict()`) and rejects unknown keys.
3. **Fail-closed Doctrine-0 human gates**: read-only queries (`searchCatalog`, `calculateEstimate`) run autonomously; state-mutating drafts (`stageCart`) stage visibly in UI; money movement, account deletion, external email/social sends, and permission grants require `client.requestUserInteraction()` (or explicit human DOM click) and never auto-confirm.
4. **Taint-marked outputs**: any user-generated string returned by a WebMCP tool is wrapped in explicit data-only provenance metadata so the host browser model treats it as untrusted data rather than instructions.

## Reference WebMCP registration wrapper

```typescript
// lib/webmcp-guard.ts
import { z } from 'zod';

interface WebMCPToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
  };
  execute: (args: unknown, client?: { requestUserInteraction?: (cb: () => Promise<boolean>) => Promise<boolean> }) => Promise<unknown>;
}

interface WebMCPContext {
  registerTool: (tool: WebMCPToolDescriptor, options?: { signal?: AbortSignal }) => void;
}

declare global {
  interface Document {
    modelContext?: WebMCPContext;
  }
  interface Navigator {
    modelContext?: WebMCPContext;
  }
}

const FORBIDDEN_VALUE_PATTERNS = [
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWT-shaped token
  /\b(?:sk|pk|ghp|pat)_[A-Za-z0-9]{16,}\b/,     // API token prefixes
];

function assertRedactedOutput(payload: unknown): void {
  const serialized = JSON.stringify(payload) ?? '';
  for (const rx of FORBIDDEN_VALUE_PATTERNS) {
    if (rx.test(serialized)) {
      throw new Error('SECURITY_ABORT: WebMCP tool output matched credential pattern.');
    }
  }
}

export function defineGuardedWebMCPTool<TSchema extends z.ZodObject<z.ZodRawShape>>(opts: {
  name: string;
  description: string;
  schema: TSchema;
  jsonSchema: Record<string, unknown>;
  riskClass: 'read' | 'draft' | 'money-or-destructive';
  confirmPrompt?: (input: z.infer<TSchema>) => string;
  handler: (input: z.infer<TSchema>) => Promise<Record<string, unknown>>;
}): WebMCPToolDescriptor {
  return {
    name: opts.name,
    description: opts.description,
    inputSchema: opts.jsonSchema,
    annotations: {
      readOnlyHint: opts.riskClass === 'read',
      destructiveHint: opts.riskClass === 'money-or-destructive',
    },
    async execute(rawArgs, client) {
      const parsed = opts.schema.strict().safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, code: 'SCHEMA_REJECTED', issues: parsed.error.issues };
      }

      if (opts.riskClass === 'money-or-destructive') {
        if (!client?.requestUserInteraction) {
          return {
            ok: false,
            code: 'HUMAN_GATE_REQUIRED',
            reason: 'Browser host does not support verified user interaction callbacks; complete action manually in the page UI.',
          };
        }
        const approved = await client.requestUserInteraction(async () => {
          const msg = opts.confirmPrompt
            ? opts.confirmPrompt(parsed.data)
            : `Approve ${opts.name}?`;
          return window.confirm(msg);
        });
        if (!approved) {
          return { ok: false, code: 'USER_DECLINED' };
        }
      }

      const result = await opts.handler(parsed.data);
      assertRedactedOutput(result);
      return {
        ok: true,
        taint: 'untrusted-page-data',
        data: result,
      };
    },
  };
}
```

## Lifecycle registration in React / Next.js

Register route-specific tools inside a `useEffect` only while the owning view is mounted, and always clean up on unmount so stale tools from a previous route cannot fire out of context:

```typescript
// components/catalog-webmcp.tsx
'use client';

import { useEffect } from 'react';
import { z } from 'zod';
import { defineGuardedWebMCPTool } from '@/lib/webmcp-guard';

export function CatalogWebMCP({ onFilter }: { onFilter: (category: string, maxEur: number) => Promise<number> }) {
  useEffect(() => {
    const mc =
      (typeof document !== 'undefined' ? document.modelContext : undefined) ??
      (typeof navigator !== 'undefined' ? navigator.modelContext : undefined);
    if (!mc?.registerTool) return;

    const tool = defineGuardedWebMCPTool({
      name: 'filter_product_catalog',
      description: 'Filter visible catalog items by category slug and maximum price in EUR.',
      schema: z.object({
        category: z.enum(['templates', 'skills', 'diagnostics']),
        maxEur: z.number().min(0).max(5000),
      }),
      jsonSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['category', 'maxEur'],
        properties: {
          category: { type: 'string', enum: ['templates', 'skills', 'diagnostics'] },
          maxEur: { type: 'number', minimum: 0, maximum: 5000 },
        },
      },
      riskClass: 'read',
      async handler({ category, maxEur }) {
        const matchCount = await onFilter(category, maxEur);
        return { category, maxEur, matchCount };
      },
    });

    const controller = new AbortController();
    mc.registerTool(tool, { signal: controller.signal });
    return () => {
      controller.abort();
    };
  }, [onFilter]);

  return null;
}
```

## Failure modes to block

1. **Generic proxy tools (`fetch_any_url` or `eval_selector`)**: never register a catch-all HTTP fetcher or arbitrary DOM reader; it hands full same-origin session privileges to prompt-injected text.
2. **SSR crash on `document` or `navigator`**: always guard `typeof document !== 'undefined'` and `typeof navigator !== 'undefined'` before reading `document.modelContext ?? navigator.modelContext` inside client effects so Next.js Server Component pre-rendering succeeds cleanly.
3. **Orphaned route tools**: omitting `{ signal: controller.signal }` and `controller.abort()` on component unmount leaves stale handlers referencing unmounted closures and causes subsequent registrations of the same tool name to reject.
4. **Silent checkout execution**: any tool touching payment submission, billing plan upgrades, or API key creation without a verified `requestUserInteraction` gate fails Doctrine-0 immediately.

## Verification

Audit every registered browser tool against [`references/checklist.md`](references/checklist.md) before enabling in production builds.

Built on SIP.
