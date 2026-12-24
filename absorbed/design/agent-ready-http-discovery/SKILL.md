---
name: agent-ready-http-discovery
description: "Bind web origins to Model Context Protocol 2026-07-28 Streamable HTTP endpoints using reverse-DNS _meta key isolation, MCP-Protocol-Version header negotiation, and origin-pinned capability descriptors. Use when wiring web origin discovery to remote MCP transports or validating _meta extension namespaces."
license: Apache-2.0
---

# Agent-ready HTTP discovery

Connect a public web domain to a remote Model Context Protocol (MCP) Streamable HTTP transport without namespace collisions, cross-origin spoofing, or version skew.

## Core protocol rules

1. **Pin `MCP-Protocol-Version` explicitly**: advertise `"2026-07-28"` in the origin discovery manifest and validate the `MCP-Protocol-Version` HTTP request header on every `POST` and `GET` to the Streamable HTTP endpoint, returning `400 Bad Request` with supported versions when mismatched.
2. **Enforce reverse-DNS `_meta` key prefixes**: per the MCP `MetaObject` specification, vendor metadata attached to tool descriptors, prompts, or responses must use reverse-DNS prefix labels (`com.acme.ui/surface-mode`, `ai.starlight.gate/risk-tier`). Never emit second-label `mcp` or `modelcontextprotocol` prefixes (`io.modelcontextprotocol/*`, `dev.mcp/*`), which are reserved exclusively for upstream protocol semantics.
3. **Same-origin or explicit CORS allowlist**: bind advertised Streamable HTTP URLs to the same parent registrable domain as the discovery card, validate the `Origin` header on browser-initiated requests to prevent DNS-rebinding attacks against loopback or intranet MCP daemons, and refuse wildcard credentials (`Access-Control-Allow-Credentials: true` with `*`).
4. **Capability honesty**: set `capabilities.tools`, `capabilities.resources`, and `capabilities.prompts` booleans strictly to what the live endpoint implements; omit `listChanged: true` unless server-push notifications are wired.

## Validation snippet

```typescript
const RESERVED_SECOND_LABELS = new Set(['mcp', 'modelcontextprotocol']);

export function isValidVendorMetaKey(key: string): boolean {
  const slashIdx = key.indexOf('/');
  if (slashIdx === -1) {
    return /^[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?$/.test(key);
  }
  const prefix = key.slice(0, slashIdx);
  const name = key.slice(slashIdx + 1);
  const labels = prefix.split('.');
  if (labels.length < 2) return false;
  if (RESERVED_SECOND_LABELS.has(labels[1].toLowerCase())) return false;
  const labelsOk = labels.every((l) => /^[A-Za-z](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(l));
  const nameOk = name === '' || /^[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?$/.test(name);
  return labelsOk && nameOk;
}
```

## Provenance

Re-expressed from `modelcontextprotocol/modelcontextprotocol` (`f440e1ea5997b8d47a736435652f99ccb7b5eeed`, Apache-2.0) `schema/2026-07-28/schema.ts` (`LATEST_PROTOCOL_VERSION` and `MetaObject` reverse-DNS reserved prefix rules), adapted into a web-origin HTTP discovery and DNS-rebinding defense contract.

Built on SIP.
