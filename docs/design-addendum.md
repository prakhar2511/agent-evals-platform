# Design addendum

## Adapter
- Hermes is invoked using the pinned `chat --query ... --oneshot` interface;
  query text is passed as one argument without shell interpretation.
- `--ignore-rules` is not a memory-only switch. It skips AGENTS.md, SOUL.md,
  .cursorrules, memory, and preloaded skills. Each run starts with a fresh
  HERMES_HOME, except that installed shared skills may be linked into it.
  The flag is used only when memory is off AND no skills are requested.
- `--yolo` bypasses approval prompts. This local runtime is not an OS sandbox;
  only run trusted task instructions and agent configurations. Agent tool
  processes can access the provider credential required by that run.
- Child processes receive a minimal environment plus only the selected
  provider key; database and unrelated service credentials are not forwarded.
- Each run and preflight starts its own foreground Hermes gateway for its
  isolated home, waits for readiness, and stops its process group afterward.
  The keyless smoke stub disables gateway startup explicitly.
- Hermes' `memory.memory_enabled` and `memory.user_profile_enabled` settings
  follow the selected memory switch. `platform_toolsets.cli` is set explicitly,
  including an empty list when no toolsets are selected.
- Usage is read from the `sessions` row in state.db; cost is recomputed from
  tokens with an operator-maintained rate table.
- SQLite is read through Node's built-in `node:sqlite` API. The parser is
  version-coupled to the state schema emitted by the pinned Hermes release.

## Task graders
- User-created tasks use built-in exact-text or contains-text deterministic
  graders. Their configuration cannot execute arbitrary shell commands.
- Fixture-backed command graders are seeded from bundled sample data and
  cannot be created through the task API.
- Task and configuration edits are blocked as soon as an experiment refers to
  them, including before its first run is saved. This check is not atomic with
  concurrent experiment creation; see the known limitations.

## Statistics
- Consistency requires a task to have at least one valid rep on both sides
  and be fully solved on a side to count as a success. Tasks with zero valid
  reps on either side are excluded (not counted as failures).
- The posterior HDI level uses a Bonferroni family-wise gate
  (1 − alpha/m). This is separate from Holm-adjusted McNemar p-values; the
  two procedures are not interchangeable.
- Verdict requires log-odds and probability-scale HDIs to agree on direction
  (or both agree on equivalence).
- Bootstrap and permutation diagnostics use fixed seeds; sign flips are
  enumerated exactly for up to 20 paired tasks.

## Model checks
Every comparison reports:
- R-hat and ESS for both configuration effects, the task effects (worst
  across tasks), and the population/hierarchy parameters.
- Posterior predictive check fraction outside 95% predictive interval.
- Prior sensitivity: max |ΔP(A>B)| under wider priors.
- Task difficulty is non-centered; its scale uses an adaptive Metropolis
  update during warmup to reduce funnel-related mixing failures. Synthetic
  null and known-effect comparisons are part of the backend test suite.

## Sequential testing
Not implemented. The fixed-sample paired design is the primary inference.

The sampler is a custom random-walk Metropolis implementation, not a
Hamiltonian Monte Carlo sampler. Its diagnostics and prior sensitivity checks
are useful safeguards, but do not replace external calibration and validation
on known simulated data before relying on model-comparison conclusions.
In particular, its split R-hat and per-chain ESS approximations are not the
rank-normalized, folded R-hat and bulk/tail ESS recommended by
[Vehtari et al.](https://arxiv.org/abs/1903.08008); the current 1.1 gate is
less stringent than their suggested 1.01 threshold.

The [Anthropic agent eval guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
recommends multiple isolated trials and reference solutions for tasks. The
free-provider demonstration uses one trial per task due to quota limits, so it
does not estimate repeatability and should not be generalized to agent tasks
or production performance.