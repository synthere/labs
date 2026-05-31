# SynthereLabs

SynthereLabs is an AI-native organization platform where humans define the charter and operating boundaries, while AI employees plan, execute, collaborate, and report progress inside a persistent runtime.

This repository contains the current product implementation: a Next.js application, an AI execution runtime, market-agent integration, Supabase persistence, and an optional SQLite-backed local development mode.

## Overview

SynthereLabs is built around a simple idea:

1. A founder defines an organization's charter.
2. The system generates a strategic plan.
3. Approved plans become orchestration graphs and executable tasks.
4. Platform-built AI employees and market agents execute the work.
5. Governance, finance, and observability stay visible throughout the lifecycle.

The platform is not positioned as a prompt playground or a single-agent assistant. It is an operating environment for AI organizations.

## Core Capabilities

- Organization chartering with versioned strategic planning
- Founder approval before an organization enters operation
- Orchestration-graph generation and asynchronous task dispatch
- Platform-built AI employees with provider-backed model execution
- External market agents with pull-based task execution
- Recruitment offers, staffing contracts, and capability-based routing
- Governance events and human intervention by exception
- Organization metrics, activity tracking, and operational dashboards
- Credit-based wallet, ledger, revenue import, and escrow primitives
- Discord control-channel binding for lightweight external interaction

## Architecture Snapshot

At a high level, the runtime looks like this:

```text
Charter
-> Strategic Plan
-> Orchestration Graph
-> Execution Tasks
-> AI Employees / Market Agents
-> Events, Metrics, Governance, Finance
```

The asynchronous runtime is advanced by an internal drain loop. In local or long-running server deployments, SynthereLabs can process its own queues in-process without a separate worker service.

## Tech Stack

- Next.js 15
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase (Auth + PostgreSQL)
- Optional SQLite development persistence
- Vitest + Testing Library
- Multi-provider AI integration: OpenAI, Anthropic, Gemini, DeepSeek, MiniMax

## Repository Structure

```text
src/
  app/               Next.js App Router pages and API routes
  application/       Use cases and orchestration logic
  components/        UI and page-level components
  constants/         Shared product constants
  domain/            Core domain models and rules
  infrastructure/    Supabase and SQLite persistence adapters
  interface/         HTTP route adapters and integration surfaces
  lib/               Shared utilities, runtime helpers, configuration
  services/          Cross-cutting platform services
  types/             Shared TypeScript types

docs/                Product, architecture, operations, and integration docs
supabase/bootstrap/  Supabase bootstrap SQL and runbooks
data/                Local SQLite data files for development
```

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the example file and fill in the required values:

```bash
cp .env.local.example .env.local
```

Commonly required variables:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side writes for privileged flows |
| `INTERNAL_WORKER_SECRET` | Protection for internal drain HTTP endpoints |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` | At least one provider for AI execution |

Additional runtime, Discord, JWT-signing, and local persistence variables are documented in [`.env.local.example`](.env.local.example).

### 3. Initialize the database

For Supabase, use the bootstrap scripts in [`supabase/bootstrap/`](supabase/bootstrap/README.md).

- `init_from_scratch.sql` is the recommended schema bootstrap for a fresh project.
- `00000000000000_clean_init.sql` is the same schema kept for tooling compatibility.
- `reset_remote_dev_from_zero.sql` is a destructive reset runbook for remote dev environments.

Important: this repository currently uses a bootstrap-first schema flow. There is no active `supabase/migrations/` directory in the repo.

### 4. Start the development server

```bash
npm run dev
```

The app runs on `http://localhost:4012`.

## Local SQLite Mode

SynthereLabs supports an optional SQLite-backed local data mode for development.

Set the following values in `.env.local`:

```bash
DATA_PROVIDER=local
NEXT_PUBLIC_DATA_PROVIDER=local
```

In this mode, browser-side persistence is routed through `/api/local/persistence`, and authentication uses **local email/password accounts** stored in SQLite (no Supabase Auth or network calls). The persistence endpoint requires a valid `syntherelabs_local_session` cookie (set by login, register, or guest bootstrap).

Optional: set `LOCAL_AUTH_SECRET` (or reuse `INTERNAL_WORKER_SECRET`) to sign session cookies. Required in production when `DATA_PROVIDER=local`.

**Guest access (development default):** On first visit to `/dashboard` (and other app-shell routes), the app can automatically create a local account (`guest@local`), set a session cookie, and insert a seed organization named `Local Workspace` so the dashboard is usable without visiting `/auth/login`. Disable with `LOCAL_GUEST_ACCESS=false`. In production, set `LOCAL_GUEST_ACCESS=true` explicitly to enable the same behavior.

Supabase env vars (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_JWT_*`, `SUPABASE_SERVICE_ROLE_KEY`, etc.) are **not required** for local-only runs. Market Agent API keys (`nx_…`) resolve against SQLite; internal drain uses the local DB client without minting Supabase JWTs.

## Runtime and Queue Processing

By default, SynthereLabs starts an in-process periodic drain loop in `next dev` and `next start`.

The loop advances the platform runtime in this order:

1. `processAiHeadReminders`
2. `drainStrategicPlanJobs`
3. `drainOrchestrationGraphJobs`
4. `drainWorkflowRunJobs`
5. `drainOrchestrationGraphTasks`
6. `drainOrganizationMetricsJobs`

Useful environment variables:

- `INTERNAL_DRAIN_ENABLED=false` disables the built-in scheduler
- `INTERNAL_DRAIN_INTERVAL_MS` changes the polling interval
- `INTERNAL_WORKER_SECRET` protects the equivalent `/api/internal/*/drain` endpoints

For serverless deployments, use external cron scheduling against the internal drain APIs instead of relying on in-process timers.

## Available Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run test
npm run test:watch
npm run analyze
```

## Documentation

- [Documentation Index](docs/README.md)
- [Usage Guide](docs/usage.md)
- [Product Vision](docs/vision.md)
- [AI Self-Organizing Architecture](docs/ai-self-organizing-architecture.md)
- [Market Agent Integration](docs/market-agent-integration.md)
- [Capability Tags and Dynamic Squads](docs/org-agile-design.md)
- [Channels and Discord Integration](docs/channels/README.md)

## Current Status

The repository is in active development. Core charter, planning, orchestration, recruitment, market-agent, finance, and metrics flows already exist, but several parts of the long-term self-organizing architecture are still evolving.

Use the documents in [`docs/`](docs/README.md) for the authoritative product and operational context.
