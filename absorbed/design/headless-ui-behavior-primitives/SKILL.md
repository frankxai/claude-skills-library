---
name: headless-ui-behavior-primitives
description: "Package headless UI behavior primitives and token-decoupled component manifests using @namespace registry templates, safe target path guards, and CSS variable theme slots. Use when distributing design-system-agnostic UI primitives across multi-brand repositories."
license: MIT
---

# Headless UI behavior primitives

Distribute reusable interactive UI primitives across multiple brand surfaces by separating behavior contracts, consumers' local path aliases, and semantic CSS variable themes.

## Core packaging rules

1. **Separate behavior state from slot styling**: author interactive primitives (`Dialog`, `Combobox`, `CommandSheet`, `StepWizard`) so keyboard navigation, focus restoration, ARIA state attributes (`data-state="open" | "closed"`), and deterministic agent hooks live in a zero-CSS controller module, while visual presentation binds solely through semantic CSS variables and `className` composition.
2. **Validate `@namespace` registry URL templates**: consumer `components.json` namespace entries must begin with `@` (`@starlight`, `@frankx`) and include the literal `{name}` interpolation token in their HTTPS template (`https://ui.example.com/r/{name}.json`). Reject bare base URLs lacking `{name}` at config parse time.
3. **Enforce safe consumer target paths**: every distributed primitive must resolve destinations through the consumer's declared `aliases` (`ui`, `components`, `hooks`, `lib`) rather than hardcoding monorepo directory depth. Block any `target` path containing parent traversal (`..`), leading root slashes, or dotfile configuration overwrites.
4. **Ship dual-polarity `cssVars` slots**: declare light and dark token values inside `cssVars.light` and `cssVars.dark` using raw channel triplets or semantic OKLCH tokens rather than embedding hardcoded hex Tailwind utilities inside primitive JSX, allowing each brand repository to adopt the behavior primitive without visual drift.

## Safe namespace validator

```typescript
export function validateRegistryNamespaceMap(registries: Record<string, string>): string[] {
  const errors: string[] = [];
  for (const [alias, template] of Object.entries(registries)) {
    if (!/^@[a-z0-9][a-z0-9-]*$/.test(alias)) {
      errors.push(`Namespace '${alias}' must start with @ followed by lowercase kebab-case.`);
    }
    if (!template.startsWith('https://') || !template.includes('{name}')) {
      errors.push(`Namespace '${alias}' URL must use HTTPS and include the {name} placeholder.`);
    }
  }
  return errors;
}
```

## Provenance

Re-expressed from `shadcn-ui/ui` (`c666d3cf934de461faf5ebfb24717cf06ab3bbd5`, MIT) `packages/registry/src/registry/schema.ts` (`registryConfigSchema`, `@` namespace key rules, `{name}` template refinement, and `rawConfigSchema` alias/cssVariables separation), adapted for multi-brand headless primitive distribution.

Built on SIP.
