# pi-llama-swap

Pi coding agent extension that registers a **llama-swap** provider and discovers models from a running [llama-swap](https://github.com/mostlygeek/llama-swap) instance.

## What it does

- Injects provider `llama-swap` with models from `GET /v1/models`
- Consumes llama-swap's `capabilities` + `metadata` (PR #842 + the `meta.llamaswap` feature) to populate pi's `reasoning`, `input`, `maxTokens`, `thinkingLevelMap`, and `compat` per model — see [Metadata mapping](#metadata-mapping)
- Resolves per-model context from llama-swap APIs (`/v1/models`, `/running`) with 256K default — see [Context window](#context-window-per-model)
- Uses OpenAI Chat Completions API (`openai-completions`) for streaming
- Reads optional config from `~/.pi/agent/pi-llama-swap.json` to override defaults

## Requirements

- [pi](https://github.com/badlogic/pi-mono) coding agent (`@earendil-works/pi-coding-agent`)
- [llama-swap](https://github.com/mostlygeek/llama-swap) running and reachable
- Node.js 18+ (for `fetch`)

## Quick start

```bash
# Terminal 1: start llama-swap (example)
llama-swap --config ~/llama-swap/config.yaml --listen 127.0.0.1:8080

# Terminal 2: load extension
cd /path/to/pi-llama-swap
pi -e .
```

In pi: `/model` → pick `llama-swap/your-model-id`.

### Commands

| Command | Args | Description |
|---------|------|-------------|
| `/llama-swap:refresh` | — | Re-fetch `/v1/models` and re-register the provider without restarting pi (picks up config edits, new models, or `LLAMA_SWAP_URL` changes) |
| `/llama-swap-set-context-length` | `<number>` or `auto` | Override context window for the current model (`auto` removes override and uses auto-detection) |

Verify from CLI:

```bash
pi -e . --list-models | grep llama-swap
curl http://127.0.0.1:8080/v1/models
```

## Configuration

### Defaults

| Setting | Default |
|---------|---------|
| Origin | `http://127.0.0.1` |
| Port | `8080` |
| Base URL | `http://127.0.0.1:8080/v1` |

No config file needed when llama-swap runs on the defaults above.

### Config file

Create `~/.pi/agent/pi-llama-swap.json` to override defaults:

```json
{
  "origin": "http://127.0.0.1",
  "port": 8080,
  "apiKey": "optional-key",
  "contextOverrides": {
    "my-model": 32768
  }
}
```

| Field | Description |
|-------|-------------|
| `origin` | Scheme + host (e.g. `http://192.168.1.10`) |
| `port` | TCP port (1–65535) |
| `basePath` | API path prefix (default `/v1`; normalized to end with `/v1`) |
| `apiKey` | Bearer token when llama-swap uses `apiKeys` |
| `contextOverrides` | Per-model context overrides (model id → tokens). Use `/llama-swap-set-context-length` instead of editing manually. |

Load order: **defaults → `~/.pi/agent/pi-llama-swap.json` → environment variables**.

### Context window (per model)

Context size is auto-detected from llama-swap's `/v1/models` and `/running` endpoints at startup, with a default of **256K** when nothing reports a value. User overrides set via `/llama-swap-set-context-length` take precedence over all auto-detected values.

The upstream `/props` probe under `/running` runs only when llama-swap itself is addressed on loopback — its backends are then on the client's own machine, and any host name in their internal proxy URL resolves here too. For a remote llama-swap, context comes from `/v1/models` and `cmd` parsing.

### Metadata mapping

Per-model capabilities and metadata authored in llama-swap's `config.yaml` are consumed from `/v1/models` and mapped onto pi's `ProviderModelConfig`:

| pi field | `/v1/models` path |
|---|---|
| `id` | `id` |
| `name` | `meta.llamaswap.name` → top-level `name` → `id` |
| `contextWindow` | `context_length` (top-level) |
| `input` | `architecture.input_modalities` (`["text","image"]`); adds `image` when `capabilities.vision` is true; defaults to `["text","image"]` when nothing is reported |
| `reasoning` | `meta.llamaswap.reasoning` (default `false`) |
| `maxTokens` | `meta.llamaswap.maxTokens` |
| `thinkingLevelMap` | `meta.llamaswap.thinkingLevelMap` (verbatim, `null` = unsupported level) |
| `compat` | `meta.llamaswap.compat` (verbatim, incl. `chatTemplateKwargs` with `$var` placeholders) |

`cmd`/`cmdStop`/`env` are **not** exposed by `/v1/models` — only `capabilities` + `metadata` — so serving llama-swap over the wire (LAN or tunnel) leaks no launch commands or secrets.

Author the metadata once in llama-swap's `config.yaml` (the SSOT); this extension only reads it back — no per-backend detection:

```yaml
# llama-swap config.yaml
models:
  my-reasoning-model:
    cmd: llama-server ...
    capabilities:
      in: [text, image]
      tools: true
      context: 262144
    metadata:
      reasoning: true
      maxTokens: 131072
      thinkingLevelMap:
        off: "low"
        minimal: null
        low: "low"
        medium: "medium"
        high: null
        xhigh: "xhigh"
        max: null
      compat:
        supportsDeveloperRole: false
        supportsReasoningEffort: false
        thinkingFormat: "chat-template"
        chatTemplateKwargs:
          enable_thinking: { "$var": "thinking.enabled" }
          reasoning_effort: { "$var": "thinking.effort", omitWhenOff: true }
          preserve_thinking: true
```

Models with no metadata fall back to safe defaults (`reasoning: false`, context from `/running` or 256K, `input: ["text","image"]`) — the pre-existing behavior.

```bash
# Restrict permissions when storing API keys
chmod 600 ~/.pi/agent/pi-llama-swap.json
```

### Environment variables

Optional runtime overrides (highest precedence):

| Variable | Purpose |
|----------|---------|
| `LLAMA_SWAP_URL` | Origin URL (scheme + host, optional port/path) |
| `LLAMA_SWAP_PORT` | Port override |
| `LLAMA_SWAP_API_KEY` | API key override |

## Auth

If llama-swap uses `apiKeys` in its config, set `"apiKey"` in `pi-llama-swap.json` or `LLAMA_SWAP_API_KEY`.

Without a key, extension uses placeholder `local-no-auth` so models appear in `/model`. Pi may send `Authorization: Bearer local-no-auth`; most unsecured local installs ignore it.

## Troubleshooting

| Symptom | What to try |
|---------|-------------|
| `Cannot reach llama-swap` | Start llama-swap; check `origin`/`port` in config file |
| HTTP 401 | Set `apiKey` in config or `LLAMA_SWAP_API_KEY` |
| 0 models | Ensure models in llama-swap config; `curl http://127.0.0.1:8080/v1/models` |
| Extension loads but chat fails | Confirm model id; first request may load model (slow) |
| Config ignored | File must be `~/.pi/agent/pi-llama-swap.json`; restart pi after edits |

## Project layout

```
pi-llama-swap/
├── index.ts          # Extension entry (commands: /llama-swap:refresh, /llama-swap-set-context-length)
├── lib/
│   ├── config.ts     # Load ~/.pi/agent/pi-llama-swap.json
│   ├── url.ts        # URL building
│   ├── client.ts     # GET /v1/models
│   ├── context.ts    # Context window from llama-swap APIs
│   ├── metadata.ts   # Extract capabilities + meta.llamaswap -> pi fields
│   ├── provider.ts   # mapOpenAIModelsToPi + registerProvider
│   └── types.ts
├── test/             # vitest (metadata + provider mapping)
├── package.json
└── README.md
```

## License

MIT (see repository if published).
