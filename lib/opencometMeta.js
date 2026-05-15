/** OpenComet Browser Assistant — product + open-stack metadata. */
const OPENCOMET_PRODUCT = {
  id: 'opencomet-browser-assistant',
  name: 'OpenComet Browser Assistant',
  tagline: 'Fully open-source AI browser + personal agent',
  legacyName: 'browser-assistant-swarm',
  license: 'MIT',
  version: '5.1.0',
};

const OPENCOMET_STACK = {
  browser: {
    engines: ['Chromium (Playwright)', 'Firefox-capable via Playwright'],
    rendering: 'Blink / Gecko (site-controlled)',
    js: 'V8 / SpiderMonkey (page context)',
    automation: ['Playwright', 'Puppeteer', 'Selenium'],
  },
  agent: {
    orchestration: 'LangGraph',
    inference: ['Ollama (local)', 'Ollama vision (llava, …)', 'vLLM (optional)'],
    models: ['llama3.2', 'llama3.1', 'mistral'],
    tools: ['DOM analyze', 'multi-step actions', 'screenshots', 'extension assist'],
  },
  openSource: {
    codebase: 'Node.js · Express · Socket.IO (this repo)',
    weights: 'Hugging Face Hub (BYOM via Ollama)',
    datasets: 'The Pile · Common Crawl (model training lineage)',
    licenses: ['MIT', 'Apache-2.0'],
  },
  surfaces: {
    dashboard: 'GET / (control plane)',
    api: [
      'POST /analyze',
      'POST /assist',
      'POST /assist/vision',
      'GET /api/health',
      'GET /api/memory/sessions',
    ],
    extension: 'Chrome MV3 side panel → POST /assist',
  },
};

module.exports = { OPENCOMET_PRODUCT, OPENCOMET_STACK };
