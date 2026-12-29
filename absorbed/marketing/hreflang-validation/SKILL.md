---
name: hreflang-validation
description: "Validate or generate hreflang for multilingual and multi-region sites: self-references, return links, language codes, canonicals and sitemaps. Use when launching a translated site, when the wrong language version appears in search, or when reviewing locale routing."
license: MIT
---

# Hreflang validation

Hreflang tells search engines which URL serves which audience. It is a hint. It neither raises a ranking nor repairs a poor translation.

## Check in this order

Earlier failures make later ones meaningless.

| # | Check | Level |
|---|---|---|
| 1 | Each URL returns 200, is indexable and is its own canonical | High |
| 2 | Each page lists itself, with exactly its canonical URL | Critical |
| 3 | Links are mutual: if A lists B, then B lists A, for every pair | Critical |
| 4 | Language is a two-letter ISO 639-1 code: `ja`, not `jp`; `en`, not `eng` | High |
| 5 | Region, if used, is ISO 3166-1 alpha-2 and follows a language: `en-GB`, not `en-UK`. `EU` and `LA` for Latin America are not valid regions | High |
| 6 | Script, if needed, follows the language: `zh-Hant`, `zh-Hans` | Medium |
| 7 | At most one `x-default` per set, pointing to the real fallback | Medium |
| 8 | Protocol, host and trailing slash match the canonical exactly | Medium |
| 9 | One delivery method for the whole site | Low |

A bare country code is a trap, because it may be a valid language: `be` means Belarusian, not Belgium.

## Delivery

- **HTML head** for a few locales. The tags must be in the server response, not added by client code.
- **HTTP header** for PDFs and other files.
- **XML sitemap** for many locales or several domains. Every locale URL gets its own `<url>` entry containing the full set. Split a sitemap at 50,000 URLs or 50 MB uncompressed.

Use a region only when the content differs by region, such as in price, stock or law. Otherwise use the language alone. Do not redirect visitors by IP address: crawlers may never reach the other versions. Offer a switcher.

Do not advise setting a target country in Search Console. That setting no longer exists.

## Generate

Build the set from one route map and render every page's tags from it. Hand-written tags lose mutual links with the first new page. When a translation does not exist, leave that locale out of the set rather than pointing it at the home page.

## Test

Crawl the built site, collect each page's set, and fail the build on any URL that is not mutual, not canonical or not 200. Report pages checked, sets checked and failures by level. A spot check of three URLs is reported as three URLs.

For Arabic or Hebrew locales, also run `rtl-interface-craft`.

## Provenance

Re-expressed from `AgriciDaniel/claude-seo`, `skills/seo-hreflang/SKILL.md`, at `63e1a5905c709e2149f0143d6c29b67892baa140` (MIT). The checks and most levels are upstream's. The order, the status and indexability check, generation from one route map and the build gate are ours. Confirm current rules in Google's own documentation on localized versions before a large migration.

Built on SIP.
