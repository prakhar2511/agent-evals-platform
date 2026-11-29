# Cost analysis

The platform records Hermes session token counts and computes an estimate from
the operator-maintained rates in `backend/src/modules/analysis/pricing.ts`.
Hermes' own estimated cost is retained separately and flagged when it differs
from the platform estimate by more than 10%. Rates change; estimates are not
provider invoices.

Experiment totals cover scored runs only when every run has a known price;
otherwise the total is unavailable. Preflight provider calls are not included
in these estimates. Check the provider account for actual charges.

The separate synthetic demo's recorded `$0.12375` is fixture data and is
**not** a provider charge. The documented real comparison used two explicit
free OpenRouter model IDs; its platform total is unavailable because those
models are not in the local price table. A separate connectivity check used the
dynamic `openrouter/free` router and is not a controlled comparison.

For capacity planning only, 150 model runs at an assumed average of 2,000
input and 500 output tokens per run imply 300K input and 75K output tokens.
Multiply those counts by the selected model's current rates; actual cost
depends on prompt size, cache usage, retries, model, and provider pricing.
For example, the repository's illustrative Claude Sonnet 4 rates of $3 per
million input tokens and $15 per million output tokens yield approximately
**$2.025** for that workload, excluding preflights, caching and infrastructure.
Local Docker compute and PostgreSQL use the operator's own machine; their
monetary cost depends on the hardware and electricity or hosting arrangement.
Verify current provider prices before running; the table is not automatically
updated.