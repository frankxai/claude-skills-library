---
name: multi-cloud-ai-architecture
description: >
  Choose the right cloud, database, mobile, desktop, and game-server tier across Vercel,
  Cloudflare, Supabase, GCP, Firebase, and native shells without infrastructure sprawl. Use when
  architecting full-stack AI apps, mobile games, or desktop studios.
license: MIT
compatibility: Agent Skills portable standard (Claude Code, Codex, Antigravity, Gemini CLI, Cursor, OpenCode)
metadata:
  version: "1.0.0"
  category: oracle-and-cloud
---

# Multi-Cloud AI & App Architecture

Assign **one canonical platform per job** so builders ship fast without paying for duplicate
databases, idle containers, or split-brain workflows.

## When to Use

- Designing the hosting, database, auth, storage, and build topology for a new AI app, SaaS,
  mobile game, or desktop studio.
- Deciding between Vercel, Cloudflare, Supabase, GCP, and Firebase (or retiring overlapping pods).

## Core Placement Matrix

| Workload | Primary Platform | Why | Avoid |
|---|---|---|---|
| **Web SaaS, Shops & Interactive UI** | **Vercel (Next.js App Router)** | Instant previews, edge middleware, AI SDK streaming | Running Next.js SSR inside idle Docker pods |
| **User Auth, Profiles & Relational App Data** | **Supabase (Postgres + RLS)** | Row-Level Security, SQL joins, single identity across web/mobile/desktop | Duplicating user auth in Firestore |
| **Edge APIs, MCP Servers, Queues & Turn-Based Rooms** | **Cloudflare (Workers + Durable Objects + D1 + R2 + Workflows)** | Global `<50ms` edge, Hibernatable WebSockets (`$0` idle), durable queues | Always-on VMs for bursty or event-driven APIs |
| **Android Builds, Heavy Containers & Media Pipelines** | **GCP (Cloud Build, Cloud Run, Secret Manager, Vertex AI)** | Scale-to-zero APK/AAB compilation and containerized FFmpeg/Python/ADK | Compiling Android Gradle locally on thin laptops |
| **Mobile-Only Push & Crash Telemetry** | **Firebase (FCM, Crashlytics, App Distribution, Remote Config)** | Best-in-class native push & crash reporting | Using Firestore as a second primary relational DB |
| **Mobile App & Game Shells** | **Capacitor 6** (local bundle `./`) or **Kotlin Jetpack Compose** | Offline-capable WebView games; native OS integration when justified | Remote-URL WebView wrappers that break offline |
| **Desktop Apps & Games** | **Electron** (full IDE/cockpit) or **Tauri v2** (lightweight 5–15 MB games/tools) | GitHub Releases / R2 CDN auto-updates + Steam/itch.io packaging | Shipping full Chromium per small casual game |

## 3-Tier Game & App Server Pattern

1. **Tier 0 — Edge Async (Workers + D1 + R2):** Solo progression, cloud saves, async leaderboards,
   and fail-closed D2C/IAP receipt verification over HTTPS.
2. **Tier 1 — Edge Real-Time Rooms (Durable Objects):** 1v1 card battlers, turn-based tactics, and
   2–16 player party rooms using Hibernatable WebSockets (`$0` while rooms sleep).
3. **Tier 2 — Authoritative Tick Server (20–30 TPS):** Real-time physics arenas or 5v5 MOBAs on
   Colyseus/Nakama (session-pinned Cloud Run or dedicated VPS/Agones) with client-side prediction
   and snapshot interpolation.

## Anti-Sprawl Checklist

- **One relational truth:** Keep user accounts and billing entitlements in Postgres (Supabase) or
  edge D1—never split across three partial stores.
- **One workflow orchestrator per process:** App-local flows stay in app workflows; cross-service
  event pipelines run in edge Workflows/Queues. Retire idle polling pods.
- **Scale-to-zero builds:** Offload Android Gradle, headless browser QA, and batch video renders to
  CI / Cloud Build / Cloud Run so local workstations stay fast.
