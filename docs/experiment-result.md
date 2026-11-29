# Real free-model experiment

**Experiment:** `86ca4f5f-c31e-4248-be99-dc857f816f94`

**Completed:** 2026-11-29, 18:23 UTC

**Verdict:** `INCONCLUSIVE` — neither a winner nor equivalence was established.

The pinned Hermes agent ran 12 deterministic text-reasoning tasks from
[`sample-data/free-comparison-tasks.json`](../sample-data/free-comparison-tasks.json),
once per task and configuration. Both configurations used OpenRouter, declared
no toolsets or skills, disabled memory, and used the local terminal backend.
The only intended configuration difference was the explicitly named model:

| Configuration | Passed | Failed | Abstained |
|---|---:|---:|---:|
| A: `liquid/lfm-3-1.7b:free` | 11 | 1 | 0 |
| B: `nvidia/nemotron-3.5-lightning:free` | 12 | 0 | 0 |

All 24 runs had persisted traces and token usage; 12 tasks were paired and
none excluded. The sole disagreement was **Production rate**: A answered
`36`, whereas the expected answer is `12`; B passed. Every other task passed
under both configurations.

The hierarchical analysis estimated A − B at **−0.247 log-odds**, with a 95%
HDI of **[−2.916, 1.581]** and posterior P(A > B) of **33.6%**. The posterior
was prior-sensitive (change in P(A > B): 0.066); the verdict was inconclusive.
The sampler's reported maximum R-hat was approximately 1.004 and minimum ESS
approximately 1,470 across the reported parameter groups. These custom
diagnostics have important limitations described in
[known limits](known-limits.md). These are the persisted results from the
software version used for this run; subsequent diagnostic and HDI fixes do
not retroactively recompute stored comparisons.

This is a small, single-trial demonstration of text responses, not a broad
agent benchmark or evidence that one model is generally better. Outputs and
free-model availability can change. One trial cannot measure repeatability,
and shared provider outages can affect multiple runs.

After this run, a configuration-mapping bug was corrected: an empty toolset
selection had not explicitly disabled Hermes' default toolsets. Both sides
were subject to the same mapping, and the tasks instructed the models not to
use tools. A rerun with the fixed mapping is not identical to this run.

Both selected model IDs were listed as free when the experiment was run; no
paid fallback was configured. The platform's total estimate was unavailable,
not zero, because those models were absent from its local pricing table.
Preflight calls are excluded from platform estimates; consult the provider's
account usage for actual billing.

## Reproduce

Start the normal stack, configure an OpenRouter key in `.env`, and confirm
that both exact `:free` model IDs remain available and free with no paid
fallback. Create the 12 tasks from the JSON dataset via the Tasks API or UI,
then create two configurations with the settings in the table above. Select
those tasks and configurations in the experiment form, choose one repetition,
and launch. This needs 24 task calls plus preflights and may hit free-tier
rate limits. Availability, model versions, responses, and conclusions can
change; don't expect identical outcomes.

For example, from the repository root in PowerShell, create the tasks and
configurations without launching any model calls:

```powershell
$api = 'http://127.0.0.1:3000/api'
$tasks = Get-Content .\sample-data\free-comparison-tasks.json -Raw | ConvertFrom-Json
foreach ($task in $tasks) {
    Invoke-RestMethod -Method Post "$api/tasks" -ContentType 'application/json' `
        -Body ($task | ConvertTo-Json -Depth 10) | Out-Null
}
foreach ($model in @('liquid/lfm-3-1.7b:free', 'nvidia/nemotron-3.5-lightning:free')) {
    $suffix = [guid]::NewGuid().ToString('N').Substring(0, 8)
    $config = @{
        name = "Replay $model $suffix"; provider = 'openrouter'; model = $model
        toolsets = @(); skills = @(); memoryEnabled = $false
        terminalBackend = 'local'; extra = @{}
    }
    Invoke-RestMethod -Method Post "$api/configs" -ContentType 'application/json' `
        -Body ($config | ConvertTo-Json -Depth 10) | Out-Null
}
```

An earlier attempt using `google/gemma-4-26b-a4b-it:free` and Liquid had zero
paired tasks because Google's preflight returned HTTP 429; it was not a
valid comparison.

## Synthetic smoke demonstration

The separate `claude-sonnet-4 vs gpt-4.1` demo used the deterministic stub,
15 tasks and five repetitions. Its `A_BETTER` result and recorded `$0.12375`
are synthetic fixture outputs, not evidence about those provider models and
not actual charges.
