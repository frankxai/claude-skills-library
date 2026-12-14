# Vercel UI SDK agent bridge verification checklist

## 1. Headless purity and determinism

- [ ] Behavior reducer and `createAgent` bridge execute in Node (`node --test`) with zero `window` or `document` globals.
- [ ] Identical sequences of `act(intent)` calls from an initial state produce byte-identical `snapshot()` outputs.
- [ ] React components subscribe via `useSyncExternalStore` (or framework equivalent) so agent `act()` mutations immediately re-render the visible UI without stale closures.

## 2. Schema and policy safety (`allow`)

- [ ] Every `act()` invocation validates input through a discriminated-union schema (`Zod` or JSON Schema) before reaching `allow()` or `reduce()`.
- [ ] Money movement, destructive deletion, credential rotation, and external message sends return `{ permitted: false, requiresHumanGate: true }` from `allow()`.
- [ ] Denied actions return a structured machine receipt (`POLICY_DENIED` or `HUMAN_GATE_REQUIRED`) without mutating state.

## 3. Context budget and privacy

- [ ] `snapshot()` payload stays under 4 KB JSON even when backing datasets exceed 1,000 items.
- [ ] `snapshot()` and `query()` whitelist explicit domain fields and never expose cookies, JWTs, API keys, or unmasked PII.
