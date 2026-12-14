# Next.js shadcn registry verification checklist

## 1. Schema and build checks

- [ ] `public/r/registry.json` validates against `https://ui.shadcn.com/schema/registry.json`.
- [ ] Every `public/r/<name>.json` carries `$schema: "https://ui.shadcn.com/schema/registry-item.json"`, lowercase kebab-case `name`, valid `type`, and non-empty `files[].content`.
- [ ] Zero `files[].path` or `files[].target` entries contain `..`, leading `/`, `.env`, `package.json`, or `.github/`.
- [ ] Internal registry authoring imports (`@/registry/...`) are normalized to `@/components/...`, `@/hooks/...`, or `@/lib/...`.

## 2. Next.js 16 HTTP delivery checks

- [ ] Dynamic route handlers `await params` (`params: Promise<{ item: string }>`).
- [ ] `GET /r/registry.json` and `GET /r/<name>.json` return `200`, `application/json`, and `Access-Control-Allow-Origin: *` for browser sandboxes.
- [ ] Unknown item slugs return JSON `404`, not HTML `200`.

## 3. Consumer CLI smoke test

- [ ] Namespace template in documentation includes the required `{name}` placeholder (`https://<host>/r/{name}.json`).
- [ ] Running `npx shadcn@latest add https://<preview-host>/r/<name>.json --yes` in a clean Next.js project installs files and passes `tsc --noEmit`.
