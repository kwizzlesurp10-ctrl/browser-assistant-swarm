# Browser Assistant Swarm

LangGraph-powered DOM analysis with pluggable browser automation (Playwright, Puppeteer, Selenium), Express API, and Socket.IO live updates.

**Requires Node.js 18+ to run.** (Puppeteer/Playwright/Selenium and LangGraph require it.)

## Setup

```bash
npm install
```

Postinstall scripts are skipped (see `.npmrc`) so install completes on any Node. **Use Node 18+ to run the app.** After switching to Node 18+, install browser binaries once:

```bash
npx playwright install
```

(Puppeteer will download Chromium on first use when run under Node 18+.)

Optional: create `screenshots` dir (created automatically at runtime if missing).

## Run

```bash
npm start
```

Server listens on `PORT` (default 3000).

## API

**POST /analyze**

Body: `{ "task": "string" }`

Runs a **multi-step Playwright loop** (Ollama proposes actions, the server applies them in a real browser, then re-reads the DOM until the model sets `done: true` or `MAX_ASSIST_STEPS` is reached). Response includes `url`, `beforeDom`, `analysis`, `actions`, and a **`steps`** array (one entry per model round).

Task string can include:

- `on <url>` — page to load (default: https://example.com)
- `edit <text>` — placeholder edit text
- `use playwright|puppeteer|selenium` — browser tool (default: playwright)

**Example**

```bash
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{"task": "Test form on https://example.com, edit CSS, demo visually, use playwright"}'
```

**POST /assist**

Body: `{ "task": "string", "html": "string (optional)", "url": "string (optional)" }` — used by the extension when the active tab’s DOM is sent as `html`; response is `{ "analysis", "actions" }`.

**Socket.IO**

Connect to receive `update` events: `parse`, `execute` (with `visuals`), `analyze` (with `analysis`).

**Screenshots**

Before/after screenshots: `GET /screenshots/before.png`, `GET /screenshots/after.png`.

## Testing

**Unit tests** (action helpers):

```bash
npm test
```

**API end-to-end** (starts the server on a free port, or on `E2E_PORT` when set, POSTs `/analyze`, asserts response). **Requires Node 18+ and Playwright installed.**

```bash
npm run test:e2e
```

**Live browser smoke** — launches Chromium, loads example.com, then hits `/analyze` on a spawned server (same Playwright + Ollama requirements as above). Set `LIVE_HEADED=1` for a visible window.

```bash
npm run test:e2e:live
```

## Env

- `PORT` — server port (default 3000)
- `E2E_PORT` — fixed port for `npm run test:e2e` / `test:e2e:live` when set; otherwise a free port is chosen
- `MAX_ASSIST_STEPS` — max Ollama rounds for `/analyze` multi-step loop (default `8`, capped at `20`)
- `ASSIST_ACTION_SETTLE_MS` — pause after each round before re-reading the DOM (default `400`)
- `HEADLESS=0` — run Playwright with GUI for server-driven flows (default is headless)
- `LIVE_HEADED=1` — run `test:e2e:live` with a headed Chromium window

## Troubleshooting

**Playwright: “Unable to locate package libicu74” / “Package libxml2 has no installation candidate”**

`sudo npx playwright install-deps` targets older distros. On **Ubuntu 25.10** (and similar) install the equivalents manually:

```bash
sudo apt-get install -y libxml2-16 libicu76 libasound2t64
```

(Use `libasound2` instead of `libasound2t64` on older Ubuntu. Use `libicu72` if `libicu76` is not available.) Headless mode often works without these; only install if the browser fails to launch.
