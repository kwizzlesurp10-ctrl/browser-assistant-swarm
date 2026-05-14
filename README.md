# DOMAnalyzer Swarm v4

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

**Socket.IO**

Connect to receive `update` events: `parse`, `execute` (with `visuals`), `analyze` (with `analysis`).

**Screenshots**

Before/after screenshots: `GET /screenshots/before.png`, `GET /screenshots/after.png`.

## Testing

End-to-end test (starts server on `E2E_PORT` (default 31999), POSTs `/analyze`, asserts response). **Requires Node 18+ and Playwright installed.**

```bash
npm run test:e2e
```

## Env

- `PORT` — server port (default 3000)
- `HEADLESS=0` — run browser with GUI (default is headless)

## Troubleshooting

**Playwright: “Unable to locate package libicu74” / “Package libxml2 has no installation candidate”**

`sudo npx playwright install-deps` targets older distros. On **Ubuntu 25.10** (and similar) install the equivalents manually:

```bash
sudo apt-get install -y libxml2-16 libicu76 libasound2t64
```

(Use `libasound2` instead of `libasound2t64` on older Ubuntu. Use `libicu72` if `libicu76` is not available.) Headless mode often works without these; only install if the browser fails to launch.
