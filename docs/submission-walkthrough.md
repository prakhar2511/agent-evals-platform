# Submission walkthrough script

This is a recording guide, not a recording. A real free-model result is
documented in [experiment-result.md](experiment-result.md); its persisted
records are available only in the local database where it was run. A
keyless stub experiment can be generated with the smoke script and must be
labeled synthetic.

## 1. Start locally

Show `docker compose up --build -d` and the app at `http://localhost:5173`.

**Narration:** “This is a local-first agent evaluation workbench. Tasks,
configurations, runs, traces, and comparisons are stored in the local
PostgreSQL database.”

## 2. Browse and create tasks

Open **Task suite**. Point out the bundled fixture-backed tasks, then create a
small task with an exact-text or contains-text grader.

**Narration:** “A task defines the instruction and a deterministic answer
check. New tasks use built-in graders rather than arbitrary shell commands;
fixture-based verifiers are supplied with the sample suite.”

## 3. Compare configurations

Open **Configurations**, show the provider/model/toolset fields, and clone a
configuration to make a new version.

**Narration:** “Configurations are versioned so comparisons can be reproduced.
Provider credentials stay in local environment configuration, not in this
form. The local runtime is intended for trusted evaluations, not as a security
sandbox.”

## 4. Launch and observe

Return to **Experiments**, select a small task set and at least two
configurations, choose repetitions, and show the planned run count. Cancel the
confirmation to avoid starting a new live experiment, or demonstrate an
already completed experiment.

**Narration:** “The same tasks and repetitions are paired across configurations.
Progress and run counts are visible while execution proceeds.”

## 5. Explain the evidence

Open a completed experiment and highlight the comparison verdict, posterior
intervals, effective and excluded task counts, and convergence or
prior-sensitivity diagnostics. Explain that inconclusive means insufficient
evidence, not equivalence.

**Narration:** “The comparison reports uncertainty and diagnostics rather than
only a winner.” Identify whether the displayed experiment is the real
free-model comparison or a synthetic stub run.

## 6. Inspect a run

Open a run record. Show the final answer, status, grader rationale, usage, and
trace timeline.

**Narration:** “The result can be traced back to an individual attempt,
including its score and the recorded execution events.”

## Submission status

The script is prepared, but the video has not been recorded.
