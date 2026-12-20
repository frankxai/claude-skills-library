---
name: vercel-ui-sdk-agent-bridge
description: "Deconstruct client UI into headless primitive behavior machines and expose an @ui-sdk/core-compatible createAgent({ state, snapshot, act, query, allow }) runtime bridge so agents inspect and drive UI state deterministically without brittle DOM selectors or screenshot scraping. Use when making React or Next.js components agent-operable, decoupling behavior from styling, or building deterministic in-app copilot bridges."
license: MIT
metadata:
  version: "1.0.0"
---

# Vercel UI SDK agent bridge

Separate interactive UI state from visual rendering so both human users (via keyboard/pointer) and AI agents (via typed runtime primitives) operate the exact same deterministic behavior controller—eliminating fragile CSS selectors, synthetic click coordinates, and vision-loop latency.

## Trigger boundaries

- **Activate when**: refactoring React/Next.js interactive surfaces into headless behavior primitives (`dialog`, `Disclosure`, `FilterTable`, `Wizard`, `CartDraft`), implementing an `@ui-sdk/core`-compatible `createAgent({ state, snapshot, act, query, allow })` bridge, or adding deterministic policy gates to in-app copilot actions.
- **Do not activate when**: registering browser-level `document.modelContext ?? navigator.modelContext` tools for external browser agents (`webmcp-browser-tools`) or serving static content discovery (`agentic-web-readiness`).

## Architectural thesis: behavior primitives over DOM scraping

Browser agents fail on production apps when forced to reverse-engineer state from aria attributes, portals, virtualized lists, and transient toast animations. Instead, model every interactive surface in three layers:

1. **Headless behavior store**: pure TypeScript state reducer + transition guards (`open`, `selectPlan`, `applyFilter`, `reset`), zero JSX or DOM refs.
2. **Agent runtime bridge (`createAgent`)**: wraps the behavior store in five typed capabilities:
   - `state`: live typed read handle (redacted of secrets/tokens).
   - `snapshot()`: serializable, compact JSON summary bounded for LLM context budgets.
   - `query(selector)`: structured read filter over items, validation errors, or available transitions.
   - `allow(intent)`: synchronous fail-closed policy predicate deciding whether an agent may invoke an action without human confirmation.
   - `act(intent)`: validates schema + checks `allow(intent)` + dispatches transition + returns `{ ok, receipt, nextSnapshot }`.
3. **Styled React view**: subscribes via `useSyncExternalStore` and renders accessible Radix/shadcn markup.

## Reference implementation (`createAgent` runtime bridge)

```typescript
// lib/ui-agent-bridge.ts
import { z } from 'zod';

export type PolicyDecision =
  | { permitted: true }
  | { permitted: false; reason: string; requiresHumanGate: boolean };

export interface CreateAgentConfig<TState, TSnapshot, TIntent extends { type: string }> {
  id: string;
  getState: () => TState;
  intentSchema: z.ZodType<TIntent>;
  snapshot: (state: TState) => TSnapshot;
  query: (state: TState, q: { field?: string; search?: string }) => unknown;
  allow: (intent: TIntent, state: TState) => PolicyDecision;
  reduce: (state: TState, intent: TIntent) => TState;
  commit: (next: TState) => void;
}

function deepFreeze<T>(value: T): Readonly<T> {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return Object.freeze(value);
}

function detachedReadonly<T>(value: T): Readonly<T> {
  return deepFreeze(structuredClone(value));
}

export function createAgent<TState, TSnapshot, TIntent extends { type: string }>(
  cfg: CreateAgentConfig<TState, TSnapshot, TIntent>
) {
  return {
    id: cfg.id,
    get state(): Readonly<TState> {
      return detachedReadonly(cfg.getState());
    },
    snapshot(): Readonly<TSnapshot> {
      return detachedReadonly(cfg.snapshot(detachedReadonly(cfg.getState())));
    },
    query(q: { field?: string; search?: string } = {}) {
      return detachedReadonly(cfg.query(detachedReadonly(cfg.getState()), q));
    },
    allow(rawIntent: unknown): PolicyDecision {
      const parsed = cfg.intentSchema.safeParse(rawIntent);
      if (!parsed.success) {
        return { permitted: false, reason: parsed.error.message, requiresHumanGate: false };
      }
      return cfg.allow(parsed.data, detachedReadonly(cfg.getState()));
    },
    act(rawIntent: unknown) {
      const parsed = cfg.intentSchema.safeParse(rawIntent);
      if (!parsed.success) {
        return {
          ok: false as const,
          code: 'INVALID_INTENT',
          reason: parsed.error.message,
          requiresHumanGate: false,
        };
      }
      const current = cfg.getState();
      const decision = cfg.allow(parsed.data, detachedReadonly(current));
      if (!decision.permitted) {
        return {
          ok: false as const,
          code: decision.requiresHumanGate ? 'HUMAN_GATE_REQUIRED' : 'POLICY_DENIED',
          reason: decision.reason,
          requiresHumanGate: decision.requiresHumanGate,
        };
      }
      const next = cfg.reduce(current, parsed.data);
      cfg.commit(next);
      return {
        ok: true as const,
        intentType: parsed.data.type,
        snapshot: detachedReadonly(cfg.snapshot(detachedReadonly(next))),
      };
    },
  };
}
```

## Wiring a plan configurator with Doctrine-0 human gates

Agents may configure drafts, compare tiers, and pre-fill parameters, but any irreversible or money-moving transition (`submitPurchase`, `deleteWorkspace`, `rotateApiKey`) **must** return `requiresHumanGate: true` from `allow` so the UI highlights the confirmation control for the human operator instead of executing silently.

```typescript
// features/plan-configurator/agent.ts
import { z } from 'zod';
import { createAgent } from '@/lib/ui-agent-bridge';

const IntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('selectTier'), tier: z.enum(['starter', 'studio', 'enterprise']) }),
  z.object({ type: z.literal('setSeats'), seats: z.number().int().min(1).max(250) }),
  z.object({ type: z.literal('stageCheckout') }),
  z.object({ type: z.literal('executeCharge') }),
]);

type ConfigState = {
  tier: 'starter' | 'studio' | 'enterprise';
  seats: number;
  checkoutStaged: boolean;
};

let store: ConfigState = { tier: 'starter', seats: 3, checkoutStaged: false };
const listeners = new Set<() => void>();

export const configuratorAgent = createAgent({
  id: 'plan-configurator',
  getState: () => store,
  intentSchema: IntentSchema,
  snapshot: (s) => ({
    tier: s.tier,
    seats: s.seats,
    checkoutStaged: s.checkoutStaged,
    unitBandLabel: s.tier === 'starter' ? 'EUR 0' : s.tier === 'studio' ? 'EUR 49/seat' : 'Custom',
    availableActions: ['selectTier', 'setSeats', 'stageCheckout'],
  }),
  query: (s, q) => (q.field === 'seats' ? s.seats : s),
  allow: (intent) => {
    if (intent.type === 'executeCharge') {
      return {
        permitted: false,
        reason: 'Agents may stage checkout drafts, but final payment execution requires human click confirmation.',
        requiresHumanGate: true,
      };
    }
    return { permitted: true };
  },
  reduce: (s, intent) => {
    switch (intent.type) {
      case 'selectTier':
        return { ...s, tier: intent.tier, checkoutStaged: false };
      case 'setSeats':
        return { ...s, seats: intent.seats, checkoutStaged: false };
      case 'stageCheckout':
        return { ...s, checkoutStaged: true };
      default:
        return s;
    }
  },
  commit: (next) => {
    store = next;
    listeners.forEach((fn) => fn());
  },
});
```

## Failure modes to block

1. **Leaking secrets or auth tokens in `snapshot()`**: never serialize raw `localStorage`, bearer tokens, session cookies, or hidden PII fields into `snapshot()` or `state`. Whitelist visible semantic fields only.
2. **Unbounded virtual-list dumps**: when wrapping a data table with 10,000 rows, cap `snapshot()` to active filters, sort state, total count, and the first 20 rows; require `query({ search })` for deeper slices.
3. **Bypassing validation in `act()`**: every agent action must pass the same Zod constraints (`min`, `max`, enum values) that the human form enforces.
4. **DOM-coupled reducers**: never call `document.querySelector` or `window.location.href` inside `reduce()`; emit declarative state flags that React effects render predictably.

## Verification

Run unit assertions against `snapshot()`, `allow()`, and `act()` in pure Node (zero jsdom required) using the checklist in [`references/checklist.md`](references/checklist.md).

Built on SIP.
