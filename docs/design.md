# Architecture and key decisions

## Components

- **NestJS API** owns experiments, tasks, configurations, run persistence, Hermes
  execution, scoring, statistical analysis, and SSE progress events.
- **PostgreSQL + Prisma** stores the source of truth: tasks, agent
  configurations, runs, traces, usage, and pairwise comparisons.
- **Vue 3 SPA** provides task and configuration management, experiment
  creation/status, comparison cards, and per-run trace inspection.
- **Hermes adapter** materializes one isolated `HERMES_HOME` and workspace per
  run, invokes the pinned one-shot CLI, and reads usage/traces from Hermes
  `state.db`.
- **Deterministic scorers** grade built-in exact/contains text answers or
  bundled fixture tasks after Hermes exits. The judge path is not production
  ready.

## Execution model

An experiment fans out over configurations, tasks, and repetitions. A global
run semaphore and a provider semaphore limit concurrency. Preconditions are
checked before each run. Invalid or infrastructure-failed runs become
abstentions and are not counted as task failures.

## Inference

Comparisons use paired task-level evidence, with multiplicity correction and
confidence intervals. The platform reports direction, probability A is better,
corrected significance, effective task count, exclusions, and sampling
diagnostics. `DATA_INSUFFICIENT` and `INCONCLUSIVE` are distinct from a proven
equivalence result.

## Assumptions

- Each repetition is independent for the purposes of the fixed-sample analysis.
- Valid pass/fail scores are Bernoulli outcomes.
- Each run uses a fresh Hermes home, except for linked shared skills.
- Docker is the supported local runtime.
- The shipped smoke path uses a deterministic Hermes-compatible stub; real
  provider results require a supported Hermes installation and provider key.
- Run directories are separated, but agent tools are not OS-sandboxed and can
  access the provider credential injected for that run. Use only trusted
  tasks/configurations and a dedicated, low-limit key.

## API

`GET/POST/PATCH /api/tasks`, `GET/POST/PATCH /api/configs`,
`POST /api/experiments`,
`GET /api/experiments/:id/comparisons`, `GET /api/runs/:id`, and
`GET /api/experiments/:id/events` (SSE).
