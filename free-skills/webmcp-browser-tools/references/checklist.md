# WebMCP browser tools verification checklist

## 1. Registration and SSR safety

- [ ] `document.modelContext ?? navigator.modelContext` feature detection runs inside client-only lifecycle hooks; `next build` passes with zero `ReferenceError: document is not defined` or `navigator is not defined`.
- [ ] Every registered tool passes `{ signal: controller.signal }` and aborts via `controller.abort()` when its owning route or dialog unmounts.
- [ ] Tool names use explicit domain verbs (`filter_product_catalog`, `stage_quote_draft`) and match `^[a-z][a-z0-9_]{2,63}$`.

## 2. Input validation and output redaction

- [ ] JSON Schema sets `additionalProperties: false` and explicit `enum` / numeric bounds on every parameter.
- [ ] Runtime handler re-validates raw arguments with `Zod` `.strict()` before invoking application logic.
- [ ] Output redaction guard rejects JWTs, bearer tokens, session cookies, and `localStorage` dumps.
- [ ] User-authored text returned in tool results is tagged as untrusted data (`taint: "untrusted-page-data"`).

## 3. Fail-closed Doctrine-0 gates

- [ ] Zero tools perform direct payment capture, subscription mutation, credential rotation, or account deletion without `client.requestUserInteraction` (failing closed when unsupported).
- [ ] Zero generic `fetch`, `localStorage`, or arbitrary DOM query tools exist in the tool registry.
