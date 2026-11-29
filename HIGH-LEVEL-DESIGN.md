# Agent Evals Platform

```text
┌────────────────────────────────────────────────────┐
│  YOU                                               │
│  Provide tasks, correct answers, and agent settings│
└─────────────────────────┬──────────────────────────┘
                          │
                          ▼
┌────────────────────────────────────────────────────┐
│  OUR APP  ·  Vue + NestJS                          │
│  Prepares runs for each task and configuration     │
└─────────────────────────┬──────────────────────────┘
                          │ Task + agent settings
                          ▼
┌────────────────────────────────────────────────────┐
│  HERMES  ·  runs locally                           │
│  Runs the agent with its tools, skills, and memory │
└─────────────────────────┬──────────────────────────┘
                          │ Sends task to model
                          ▼
┌────────────────────────────────────────────────────┐
│  OPENROUTER → MODEL  ·  hosted externally          │
│  Routes the request to Liquid, NVIDIA, or another  │
│  selected model and returns its answer             │
└─────────────────────────┬──────────────────────────┘
                          │ Answer returns via Hermes,
                          │ along with the session trace
                          ▼
┌────────────────────────────────────────────────────┐
│  OUR APP  ·  grading + analysis                    │
│  Checks answers, compares results, and saves them  │
└─────────────────────────┬──────────────────────────┘
                          │
                          ▼
┌────────────────────────────────────────────────────┐
│  YOU SEE                                           │
│  Scores, uncertainty, and individual run traces    │
└────────────────────────────────────────────────────┘
```

- **Our app:** Vue displays the results; the NestJS backend coordinates runs,
  grades answers, and saves results in PostgreSQL.
- **Hermes:** Runs each agent configuration and manages its tools, skills,
  memory, and session trace.
- **OpenRouter:** Connects Hermes to the selected hosted model.

Each agent configuration specifies a model, provider, tools, skills, and memory.
The app keeps the correct answers for grading instead of sending them to the
model.

## Example

We tested Liquid and NVIDIA on 12 tasks, once each: **24 runs** in total.
Liquid passed **11/12** and NVIDIA passed **12/12**. The result was
**inconclusive**: this small test does not prove that either model is better.

See [experiment details](docs/experiment-result.md) for the limitations.
