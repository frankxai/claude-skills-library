---
name: safe-history-backfill
description: "Move historical records into a new system once, with a sample checkpoint, resume without duplicates, and counts that reconcile. Use when migrating traces, events, contacts, orders, posts or analytics between vendors, or when a backfill was interrupted and must resume."
license: MIT
---

# Safe history backfill

The common failure is a rerun that sends everything twice. Stable IDs alone do not prevent it: many ingestion APIs accept the same ID again and store or bill a second copy.

## Design

- **Destination IDs** come deterministically from source IDs, for example a hash prefix. This makes reconciliation possible. It does not make a resend safe.
- **A sent log** makes a resend safe. Append each source ID after the destination confirms it, and skip logged IDs on every run, including those from the sample.
- **An ambiguous result**, such as a timeout after sending, goes to a separate `unknown` list. Look the ID up in the destination before you send it again.
- **Original timestamps** must survive. Some SDKs stamp the current time, so check in the sample and use the raw import endpoint when needed.
- **The window has two ends.** Start at the agreed cutoff and stop at the moment live traffic switched over. Without the second bound, records near the switch arrive twice. Filter in the source query, not after download.
- **Order follows dependencies.** Definitions first, then parents, then the records that point at them.

Use the vendor's documented export. On a 404 or 405, read the documentation again rather than guessing another path. Check that credentials exist without printing them.

## Run

1. **Count** the source per record type for the window, and estimate the ingestion cost.
2. **Sample** about ten records spread over the range. Give the owner links to them in the destination and stop. Continue after they confirm hierarchy, timestamps, amounts and attachments.
3. **Full run** in pages, with progress after each. A failed record goes to a retry file with its source ID; it does not end the run.
4. **Retry** from that file only.
5. **Reconcile** and publish the table:

| Type | Source | Sent | Destination | Failed | Unexplained |
|---|---|---|---|---|---|

`Unexplained` must be zero, or be written up. A destination count above the source count means records were sent twice. It does not settle by itself.

List what cannot be migrated, such as dashboards, permissions and vendor-side automations, before the run rather than after it.

## Limits

The sample checkpoint is a real stop. Agents do not approve their own sample. Keep the source readable until the owner accepts the reconciliation, and never delete source data as part of the same job.

## Provenance

Re-expressed from `langfuse/skills`, `skills/migrate-to-langfuse/references/reingest-history.md`, at `e2b82c9d6b83520c1cba5476c98b3f9973f0d42d` (MIT). Upstream covers one observability product; this version is vendor-neutral. The sent log, bounded window, sample stop and reconciliation are upstream's. The `unknown` list, the unexplained column and the source-retention rule are ours.

Built on SIP.
