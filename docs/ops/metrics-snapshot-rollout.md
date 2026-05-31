# Metrics Snapshot Rollout Checklist

This document describes the intended rollout and validation approach for the `GET /api/organizations/metrics` read path.

## Goal

The goal is to keep organization metrics on a light read path:

- read from `organization_metrics_snapshots` whenever possible
- enqueue asynchronous refresh work only when the snapshot is missing or stale

This should improve dashboard and market-page responsiveness while preserving eventual freshness.

## Current Read Model

1. The API reads from `organization_metrics_snapshots`.
2. If the snapshot is missing or stale, the API still returns the best available view and enqueues a refresh.
3. Background processing picks up jobs from `organization_metrics_jobs`.
4. The job recomputes metrics and writes the new snapshot.

## Rollout Notes

For fresh environments, the required metrics objects are already part of the bootstrap schema under `supabase/bootstrap/`.

For existing environments, verify that the current database contains:

- `organization_metrics_snapshots`
- `organization_metrics_jobs`
- `claim_next_organization_metrics_job()`

Before rollout, confirm:

1. The database schema is up to date for the metrics snapshot tables and indexes.
2. Internal drain processing is enabled or scheduled.
3. The dashboard and market views are reading through the snapshot-backed API.

## Validation Targets

### API latency

Track:

- P50
- P95
- P99

Expected result:

- materially lower tail latency compared with synchronous recomputation

### Background stability

Track:

- queue depth
- success rate
- failure rate
- stale snapshot catch-up time

### Page experience

Track:

- dashboard first-load latency
- organization-detail responsiveness
- market-organizations page responsiveness

## Useful Logs

Look for these log prefixes:

- `[perf][api][organizations/metrics]`
- `[perf][page][market][organizations][initial]`
- `[perf][metrics]`
- `[perf][metrics][job]`
- `[perf][metrics][drain]`

Important counters include snapshot hits, misses, stale reads, refresh requests, job duration, and drain throughput.

## Rollback Strategy

1. Pause or lower the metrics-job drain frequency.
2. Keep serving the latest available snapshots instead of forcing synchronous recomputation.
3. Inspect queue growth, worker configuration, and error logs.
4. If necessary, roll back the application code while keeping harmless schema objects in place.
