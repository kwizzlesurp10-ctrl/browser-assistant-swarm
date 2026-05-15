# Browser Assistant Roadmap: browser-assistant-swarm

## Status: Design Finalized (Phase 1 Starting)

### Phase 1: Chrome Extension Scaffolding (COMPLETED)
- [x] Create `extension/` directory.
- [x] Implement `manifest.json` (V3).
- [x] Build basic `sidepanel.html` and `sidepanel.js` (Chat Interface).
- [x] Implement `background.js` (Service Worker).
- [x] Implement `content.js` (DOM Interaction).

### Phase 2: Backend AI Adaptation (COMPLETED)
- [x] Refactor `server.js` to expose an AI-as-a-service API.
- [x] Decouple LangGraph nodes from Playwright browser instances.
- [x] Create new entry point for extension-provided DOM contexts.
- [x] Implement structural action JSON output format.

### Phase 3: Integration & UX (COMPLETED)
- [x] Connect Extension Side Panel to Node.js via WebSocket/HTTP.
- [x] Implement action relay from Side Panel to Content Script.
- [x] Add visual cues (highlighting) for AI actions on the page.
- [x] Implement "Follow-along" navigation.

### Phase 4: Refinement & Testing
- [ ] End-to-end testing with live browser.
- [ ] Support for complex tasks (multi-step flows).
- [ ] UI/UX polishing for the Side Panel.
