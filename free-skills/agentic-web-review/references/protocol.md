# Buyer answer review · draft profile 0.1

## Why keep a separate test?

A renderer and its tests can agree perfectly on the wrong price. Freeze independent expectations from approved terms, compare them to the published page, then ask a client to retrieve them. A discrepancy goes back to the owner of the source. Never write the expected answer from the client output.

## Evidence contract

Each record has revision 1, an HTTPS source, a capture date and five nonempty text selections. The candidate contains source and those same five keys, using null when unanswered. Use JSON with unique keys. Record and candidate hashes cover parsed JSON reserialized in input key order. The excerpt hash covers UTF-8 text. Hashes identify inputs for replay and do not authenticate the publisher.

| Selection | Source to inspect | Failure worth fixing |
| --- | --- | --- |
| offer | Page heading for one product | Parent brand substituted for service |
| scope | Participant and delivery terms | A limit inherited from a different tier |
| price | Full price sentence | Floor or estimate promoted to a fixed price |
| terms | Approval, validity or exclusions | Quote treated as a completed sale |
| next | Actual handoff instructions | An enquiry treated as a booking |

A match requires the exact URL, whitespace-normalized substrings in the captured text, and exact normalized selections in the candidate. A reviewer must check attribution, adjacency, negation, freshness and the full reply. Paraphrases can be accurate. A word-for-word excerpt can be misleading. Unreviewed samples, hand-written fixtures and client runs must stay separate. Do not report a model success rate from this checker.

## Apply to an existing site

- Find the existing product record. Where an AX site manifest exists, inspect name, answer.who, pricing.model, pricing.note, answer.limits and answer.start. Follow resource links to the offer. Keep the five selections in the test folder. Do not introduce a second product feed.
- Keep the offer name, amount, unit, exclusions and approval step adjacent in the first HTML response. Use one main landmark, visible focus, meaningful heading order and a link that says what it does. Verify the page at 320px and desktop with and without scripts. Keep the decision accessible without interaction.
- Compare visible copy with product-specific structured data when present. Organization metadata alone says nothing about price. Do not invent a purchasable Offer for a planning estimate. Confirm the final destination and the text the user sees before submitting.
- For a live study, freeze at least three decisions and two independent clients. Log each attempt, including failures. Have a separate reviewer judge correctness and source support for every material claim. Report complete supported decisions divided by attempts, supported correct claims divided by claims, and unanswered tasks separately. Use undefined for a zero denominator. Rerun after changing only the disputed surface.

## Contribute a reproducible case

Submit the smallest redistributable fixture and its expected result. Include the failing and corrected replies, license, reproduction command, reviewer, limitation and the exact behavior under discussion. Remove customer data, internal URLs and access details. A maintainer can replay without accounts. For a generalization, reproduce on an unrelated offer and ask the upstream maintainers where an example belongs before proposing a rule.

[Agent Skills](https://agentskills.io/specification) defines packaging. [AgentReady](https://agentready.org/) informs the discovery and reading review. [Schema.org Offer](https://schema.org/Offer) describes commercial metadata. This profile is a Starlight experiment with no certification or endorsement.
