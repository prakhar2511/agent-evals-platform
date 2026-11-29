# Known limits

1. The model-judge path is not wired to a grader and fails closed. User-created
   tasks currently use exact-text or contains-text checks.
2. Heavy infra flakiness shrinks effective T; excluded count is reported.
3. Hermes CLI and `state.db` parsing are coupled to v0.23.4; upgrades require
   compatibility tests against the new image and database schema.
4. Small task sets (T=15) produce wide CIs. DATA_INSUFFICIENT at T<10 is a
   feature, not a bug.
5. No cross-run memory modeling. Each run is isolated.
6. No cost enforcement or reliable pre-run provider-cost forecast.
7. The custom sampler and its split R-hat and per-chain ESS approximations are
   not a substitute for a validated inference library. The current R-hat gate
   is 1.1; it is not the more stringent rank-normalized and folded 1.01
   diagnostic recommended in modern MCMC guidance. Treat verdicts as
   exploratory and externally validate important decisions. The alternative
   prior run used for sensitivity analysis does not have a separate
   convergence gate.
8. The local executor is not an OS sandbox. Agent tool processes can access
   their provider key; use only trusted evaluation content and dedicated,
   low-limit credentials.
9. Experiment execution is in-process, not a durable queue. On a backend
   restart, unfinished experiments are marked failed rather than resumed.
   The recovery logic assumes a single backend instance.
10. Editing an input concurrently with creating an experiment can race with
    the immutability check. Avoid concurrent edits and launches; inputs are
    references rather than transactional snapshots.
11. The free-model comparison uses only one trial per task and simple,
    deterministic text graders. It is not a broad agent-capability benchmark.
12. Shared installed skills are linked from the default Hermes home into each
    run home. They are not immutable snapshots and may be modified by trusted
    agent processes. Skills must be installed in that home to be preloaded.