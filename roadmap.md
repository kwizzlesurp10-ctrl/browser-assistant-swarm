# OpenComet Browser Assistant — Roadmap

## Status: v5 merge (OpenComet + Browser Assistant Swarm)

### Completed — Browser Assistant Swarm core
- [x] Playwright multi-step `/analyze` loop with screenshots & DOM navigator
- [x] LangGraph `/assist` for extension-provided DOM
- [x] Dashboard UI, Socket.IO live log, Chrome MV3 side panel
- [x] Google search selector fixes (textarea, Enter submit, consent overlays)

### Completed — OpenComet merge (v5)
- [x] Product identity: **OpenComet Browser Assistant**
- [x] `lib/llmProvider.js` — Ollama + optional vLLM
- [x] `lib/opencometMeta.js` — open-stack metadata
- [x] `GET /api/opencomet/stack`
- [x] Unified health (`product`, `llmProvider`, `llm` probe)
- [x] Extension + dashboard rebranding

### Completed — agent & browser depth (v5.1)
- [x] Agent memory — JSON session log (`data/agent-memory.json`, `GET /api/memory/sessions`)
- [x] Firefox Playwright option (`PLAYWRIGHT_BROWSER=firefox`)
- [x] Extension configurable backend URL (`chrome.storage.sync`)
- [x] Approval guard for sensitive actions (`AUTO_APPROVE_SENSITIVE=1` to override)

### Next
- [ ] Hugging Face Inference / Jobs as optional provider
- [ ] STORM-style research loop (multi-tab synthesis)
- [ ] Redis/SQLite memory backend (optional upgrade from JSON file)

### Community
- [ ] Publish extension build to GitHub Releases
- [ ] Discord / GitHub Discussions link in README
