# Agent Evals Platform

Evidence-based comparison of Hermes Agent configurations.

## Quick start

    docker compose up --build -d

The backend applies the Prisma schema and seeds the sample tasks/configurations
on first start. Open http://localhost:5173. Docker Compose 2.24 or newer is
required; `.env` is optional for startup. Real provider runs require a
`PROVIDER_API_KEY`; copy `.env.example` to `.env` and set it locally before
launching a live experiment. The keyless smoke test uses a deterministic stub
and is not a real model comparison.

The UI includes task creation/editing, versioned agent configurations,
experiment launch, progress, comparisons, and per-run inspection. User-created
tasks can use built-in exact-text or contains-text grading; arbitrary shell
graders are reserved for bundled fixture tasks. The local backend requires
Node.js 22.5+ when run outside Docker.

**Trust boundary:** agent execution is local, not an OS sandbox. An agent's
tool processes can access that run's provider credential. Only run trusted
tasks/configurations and use a dedicated provider key with a spending limit.

## Deliverables

- Architecture: [docs/design.md](docs/design.md)
- Known limitations: [docs/known-limits.md](docs/known-limits.md)
- Cost assumptions: [docs/cost-analysis.md](docs/cost-analysis.md)
- Demonstrated experiment: [docs/experiment-result.md](docs/experiment-result.md)
- Walkthrough script: [docs/submission-walkthrough.md](docs/submission-walkthrough.md)

## Smoke test (no API key required)

    .\scripts\smoke.ps1

On Linux/macOS, run `bash scripts/smoke.sh`.

## Real Hermes run

Set `PROVIDER_API_KEY` in `.env`, select supported Hermes models/configurations,
and launch an experiment. The container uses the version-pinned official Hermes
v0.23.4 image pinned by digest. Provider usage is not
cost-capped by the platform; review the planned run count and provider limits
before starting live evaluations.

For a free connectivity check, use OpenRouter with the model `openrouter/free`
and no paid fallback. Free-model availability and rate limits vary. This router
selects models dynamically, so it is not suitable for a controlled comparison
between specific models.
