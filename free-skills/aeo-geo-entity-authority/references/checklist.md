# AEO and GEO entity authority verification checklist

## 1. Entity graph and canonical metadata

- [ ] `<link rel="canonical">` points to the exact HTTPS production URL with no query parameters.
- [ ] Non-production preview deployments emit `X-Robots-Tag: noindex, nofollow`.
- [ ] `<script type="application/ld+json">` escapes `<` as `\u003c`, parses cleanly as JSON, and links `@graph` nodes via stable `#organization` and `#software` `@id` URIs.
- [ ] Zero fabricated `AggregateRating`, fake review counts, or unverified `sameAs` links exist in JSON-LD.

## 2. Verifiable answer blocks and citation hygiene

- [ ] Every core H2 opens with a 40–75 word self-contained answer block naming the entity explicitly without pronoun ambiguity.
- [ ] All numerical claims, benchmarks, and ecosystem counts carry an explicit `as of YYYY-MM-DD` verification date and source note.
- [ ] Comparison tables state concrete architectural trade-offs and name specific scenarios where the alternative is the better fit.

## 3. Server-rendered HTML budget

- [ ] `curl -s https://<host>/<path>` (no JS execution) contains the full `<h1>`, primary answer blocks, comparison tables, and FAQ text.
- [ ] Primary entity graph and lead answer block appear within the first 32 KB of the HTML response.
- [ ] Serialized client props exclude unused CMS blobs, keeping total HTML document weight under 150 KB.
