# Optional local advice for the five trade roles

Use fictional inputs. Run from the repository root with Node.js 24. The adviser reuses the [local Ollama adapter](../workbench/assist/model.js). It requires no npm packages, hosted API key or model download by this project.

## Try a local model

Start your own Ollama service in local-only mode with an already installed, trusted GGUF chat model. The adapter targets 127.0.0.1 on port 11434 and checks model metadata before submitting the decision packet. The operator controls the service and any network activity on the host. Use a local chat model with structured output support. The adapter rejects remote metadata and tags containing `cloud`. Set `HOVLEM_OLLAMA_MODEL` to your installed tag. Replace the placeholder in this PowerShell example.

```powershell
$env:HOVLEM_OLLAMA_MODEL = 'your-installed-tag'
node team/cli.js --local
node team/cli.js --local --simulate-reviews
```

The second command explicitly simulates the human review gates for the exercise. No command sends mail or changes real orders.

## Decision boundary

Each role gets a separate instruction, goal, scoped observations and labeled choices. Sales checks whether the buyer confirmed a change. Sourcing compares eligible quotes against the warehouse deadline. Pricing checks gross margin. Quality checks inspection limits. Logistics reconciles distinct receipt IDs.

The adviser accepts a single listed ID, including `ESCALATE`. Missing configuration, invalid replies and transport errors raise errors at the adviser boundary. The workflow independently enforces its decision rules and review gates. The CLI returns exit code 2 for configuration, input and model errors. Read the JSON `status` field even on exit code 0. Both `REVIEW` and `HOLD` stop the workflow. A valid ID can still be wrong. Check the evidence before acting.

## Tests

```sh
node --test team/advisor.test.js
```

Tests exercise five role prompts with injected planner doubles, escalation, malformed inputs, invalid suggestions, planner failure and missing configuration. They do not evaluate a real model's judgment, speed or hardware requirements.
