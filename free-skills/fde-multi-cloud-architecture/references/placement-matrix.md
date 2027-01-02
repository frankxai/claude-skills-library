# Placement matrix

Treat each row as an option. A single request rarely needs every row.

| Location | Candidate work | Test before admission | Cost to include |
| --- | --- | --- | --- |
| Cloudflare Workers | Validate public requests, fetch R2 editions, resolve D1 revision state and retrieve Vectorize matches | Withdraw a section and check that stale vectors cannot restore it | CPU time, reads, storage and index queries |
| Vercel AI SDK | Stream a draft from a server route and handle cancellation | Disconnect the client and measure when inference stops. Check the hosting region separately | Execution, transfer and tokens after cancellation |
| Google Cloud (GCP) | Use Gemini through an approved Vertex AI endpoint | Verify model availability, processing location and trace retention for the selected endpoint | Input, output, cached context and retrieval |
| AWS | Invoke Amazon Bedrock alongside approved AWS data | Compare every inference profile destination with the regional allowlist | Inference, retries, transfer and reserved capacity |
| Azure | Use Microsoft Foundry, formerly Azure AI Foundry, within the operator’s project | Confirm the deployment type, processing geography and trace readers | Token or provisioned capacity and log retention |
| Local hybrid | Run retrieval and private comparison on site | Remove connectivity, expire the cached source and require an explicit stop | Hardware amortization, idle time, power and support |

## Economics drill

Use one currency and one accounting window. Divide all inference, storage, compute, transfer, retry and human review costs by accepted results. Count each charge once. A synthetic batch costing 24 units for 120 attempts and 80 accepted answers costs 0.30 per accepted answer. With zero accepted results the ratio is undefined. Report total cost and the failed batch.

Record p95 from end-to-end samples. Adding hop percentiles does not give the request percentile. Report time to first useful output separately from final completion and failure rate.

## Reversal gates

- **Route switch.** Replay the same cases against both models and prove the prior route still works.
- **State migration.** Export, restore and reconcile source IDs, revisions and deletions before cutover.
- **External disclosure.** Confirm the data owner approved the recipient and every field before transmission. Changing a key later cannot undo disclosure.
