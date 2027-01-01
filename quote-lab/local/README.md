# Optional local RAG for quote review

Run this companion from the repository root with Node.js 24. The default command works without model configuration. In that mode it returns the ordinary retrieval answer and a `NOT_CONFIGURED` reason when evidence exists.

```sh
node quote-lab/local/index.js B "LT-12 燈數和交期"
node --test quote-lab/local/index.test.js
```

## Use an existing Ollama installation

Use fictional inputs. Set `OLLAMA_NO_CLOUD=1` in the **Ollama service** environment before starting it. Confirm [local-only mode](https://docs.ollama.com/faq) and use trusted local GGUF models that you have already installed. Replace both sample names with the model tags on your machine. Check their licenses.

PowerShell example for a separate client shell

```powershell
$env:HOVLEM_EMBED_MODEL = 'embeddinggemma'
$env:HOVLEM_OLLAMA_MODEL = 'llama3.2'
node quote-lab/local/index.js B "LT-12 燈數和交期"
```

On macOS or Linux, use `export HOVLEM_EMBED_MODEL=embeddinggemma` and `export HOVLEM_OLLAMA_MODEL=llama3.2` before running the same Node.js command. The client uses only 127.0.0.1 on port 11434. It never pulls models, follows redirects or calls hosted services. Keep this loopback service under your control. The client cannot independently verify that the server has disabled cloud features.

## What the draft contains

1. The CLI calls `core.search` for the requested revision. Only its one to three allowed passages enter this step. No evidence means no inference.
2. The client checks both tags through [model details](https://docs.ollama.com/api-reference/show-model-details) before submitting the question. It requires local GGUF metadata.
3. [Embeddings](https://docs.ollama.com/api/embed) rerank the passages by cosine similarity. They cannot expand the source set.
4. [Chat](https://docs.ollama.com/api/chat) generates a reference list using a constrained schema. The renderer copies each selected passage verbatim with its document ID and section. The model cannot insert new prices, promises or approval actions. A reader still needs to check relevance, missing context and revision.

`mode: local` means both inference steps succeeded. `mode: fallback` retains the ordinary retrieval result and describes why inference did not run or failed. A revision mismatch suppresses all passages. Neither mode changes the quote decision. No message is sent. Calling `generate({question, result})` directly requires a trusted result from the same question and revision.

The unit tests mock all HTTP traffic. They validate interfaces, ranking, refusal paths and rendering. They do not measure model performance, installation status or hardware compatibility.
