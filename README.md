# OpenComet Browser Assistant

**Fully open-source AI browser + personal agent** — merged from **Browser Assistant Swarm** (control plane) and the OpenComet architecture (open Chromium stack + local LLM agent).

| Layer | This repo |
|--------|-----------|
| **Browser engine** | Chromium via Playwright (headless/headed); Puppeteer & Selenium optional |
| **Rendering / JS** | Site-controlled Blink + V8 (pages you automate) |
| **Agent core** | LangGraph (`/assist`) + multi-step loop (`/analyze`) |
| **Local inference** | Ollama (default) · optional **vLLM** (OpenAI-compatible) |
| **Open tools** | Playwright actions, DOM navigator, screenshots, Chrome MV3 side panel |
| **Surfaces** | Dashboard `http://localhost:3000` · REST API · `extension/` side panel |

```mermaid
flowchart TB
  subgraph surfaces["Surfaces"]
    D[Dashboard UI]
    E[Chrome extension]
    API[REST + Socket.IO]
  end
  subgraph agent["Open agent core"]
    LG[LangGraph]
    MS[Multi-step analyze]
  end
  subgraph llm["Local inference"]
    O[Ollama]
    V[vLLM optional]
  end
  subgraph browser["Open browser automation"]
    PW[Playwright Chromium]
    PU[Puppeteer]
    SE[Selenium]
  end
  D --> API
  E --> API
  API --> LG
  API --> MS
  LG --> O
  LG --> V
  MS --> O
  MS --> V
  MS --> PW
  LG --> PW
```

**Requires Node.js 18+.**

## Setup

```bash
npm install
npx playwright install   # once, on Node 18+
```

## Run

```bash
npm start
```

Open **http://localhost:3000** (dashboard) or load **`extension/`** in Chrome (`chrome://extensions` → Load unpacked).

## API

| Endpoint | Purpose |
|----------|---------|
| `POST /analyze` | Multi-step Playwright + LLM until `done` or max steps |
| `POST /assist` | LangGraph assist (extension sends tab HTML) |
| `GET /api/health` | Product, model, LLM probe |
| `GET /api/opencomet/stack` | Open-stack metadata (engines, licenses, surfaces) |
| `GET /api/memory/sessions` | Recent analyze/assist runs (local JSON log) |
| Socket.IO `update` | Live stages: `parse`, `decide`, `screenshots`, `analyze` |

**Example**

```bash
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{"task": "On https://google.com, search for golden duck, use playwright"}'
```

## LLM configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_MODEL` / `MODEL` | `llama3.2` | Model id (`llama3.1`, `mistral`, …) |
| `OLLAMA_URL` | `http://localhost:11434/api/generate` | Ollama generate endpoint |
| `LLM_PROVIDER` | `ollama` | Set `vllm` when using vLLM |
| `VLLM_BASE_URL` | — | e.g. `http://localhost:8000` |
| `VLLM_API_KEY` | — | Optional bearer token |

Recommended local models: **Llama 3.1 / 3.2**, **Mistral** (pull via `ollama pull`).

## Browser / agent env

| Variable | Default |
|----------|---------|
| `PORT` | `3000` |
| `MAX_ASSIST_STEPS` | `8` |
| `HEADLESS` | `1` (set `0` for visible browser) |
| `ACTION_TIMEOUT_MS` | `5000` |
| `DOM_RESPONSE_MAX_CHARS` | `100000` |
| `PLAYWRIGHT_BROWSER` | `chromium` (or `firefox`) |
| `AUTO_APPROVE_SENSITIVE` | unset — blocks pay/delete/password-like actions |
| `AGENT_MEMORY_PATH` | `data/agent-memory.json` |

**Extension:** open the side panel → **Control plane** → set API base URL (default `http://localhost:3000`).

## Testing

```bash
npm test
npm run test:e2e
npm run test:e2e:live   # LIVE_HEADED=1 for visible Chromium
```

## Legacy name

Package import name remains compatible: **`browser-assistant-swarm`** workflows map to **OpenComet Browser Assistant** v5. The npm package name is `opencomet-browser-assistant`.

## Related open projects

- [OpenComet](https://github.com/svsairevanth/opencomet) — community Chrome extension (BYOK research agent)
- This repo — **self-hosted control plane** with LangGraph + Playwright + local Ollama

## License

MIT (see upstream contributions).
