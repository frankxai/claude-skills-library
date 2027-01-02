---
name: fde-multi-cloud-architecture
description: "Use when a forward-deployed engineer must place an AI workload across Cloudflare, Vercel, Google Cloud, AWS, Azure or local infrastructure. Compare data boundaries, cost per accepted outcome and recovery before recommending a route."
license: MIT
metadata:
  version: "1.0.0"
  owner: "frankxai"
---

# Multi-cloud architecture for forward-deployed engineers

Take one real request from input to accepted result. Identify who operates it, what counts as success and which fields must never leave the site. Produce a placement decision that an operator can reverse. Do not deploy, buy capacity or change permissions.

## Work from the request

1. **Map the data.** List inputs, derived text, embeddings, traces, retries and backups. For each, record the owner, tenant, approved regions, retention and deletion path. An unknown destination disqualifies a route until reviewed.
2. **Draw the smallest route.** Start with a single approved runtime. Compare it with a split path from the [placement matrix](references/placement-matrix.md). Add a network hop only when it removes a specific constraint or improves a measured outcome.
3. **Separate key ownership from isolation.** Ask whether BYOK means a model API key or an encryption key. Record who controls each, who operates the tenant and who can inspect traces. Verify isolation independently.
4. **Measure under failure.** Replay a fixed synthetic workload in the intended region. Include cold starts, cancellation, timeout, an expired source and the loss of one provider. Count retries and reviewer time. Mark unmeasured values unknown.
5. **Choose and challenge.** Reject policy violations before comparing latency and unit cost. Name the runner-up and the measured change that would reverse the choice. If neither route qualifies, stop and identify the missing decision.
6. **Plan recovery.** Name the rollback owner, trigger, prior route and state export. Recheck the policy on every retry. A timeout grants no permission to switch regions or spend more.

## Decision record

Return a route diagram with allowed fields on each hop, the rejected alternative, measurement window, p95 completion time, cost per accepted result, outstanding approvals and a recovery drill. Label any illustrative numbers. Include a way to verify that no forbidden field reached a trace.

For an on-site incident log, request a public manual section by ID. Compare it with the log locally. When the cloud route fails, use a current local edition or report that the manual is unavailable. Test with a synthetic marker and inspect the captured outbound payloads and logs.

[AI operations field notes](https://www.frankx.ai/ai-ops?intent=skill&skill=fde-multi-cloud-architecture)
