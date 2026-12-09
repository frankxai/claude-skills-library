# Unattended loops

A scheduled job is alive only if its artifact says so.

## Registration

Every job declares, up front: a heartbeat path, a stale-after window, and the signature of a failed run (empty output, auth prompt, an error page that looks like content). Missing any of the three and it is not registered.

## Evidence

- Write a receipt with a timestamp and a payload that changes when the work changes.
- Exit code 0 is not evidence. A timeout with a fresh heartbeat is a failure.
- A receipt byte-identical to yesterday's is a failure.
- Log the exact command and its raw output excerpt.

## Admission

Three consecutive dead receipts and the job is held, not retried forever. It gets one probe run per day and reopens itself on a real finding. A quiet job is not a dead one; judge by artifact, not by recency.

## Stop

At handoff, stop the servers, watchers and model jobs this session started. A loop that survives its owner is a leak.
