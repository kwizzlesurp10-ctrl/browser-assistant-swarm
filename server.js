require('./lib/loadEnv');

const {
  StateGraph,
  Annotation,
  MemorySaver,
  START,
  END,
} = require('@langchain/langgraph');
const puppeteer = require('puppeteer');
const { Builder, Key } = require('selenium-webdriver');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const diff = require('diff');
const fs = require('fs');
const path = require('path');
const { runAnalyzeMultiStep } = require('./lib/runAnalyzeMultiStep');
const { BROWSER_ACTION_RULES } = require('./lib/actionRules');
const { OPENCOMET_PRODUCT, OPENCOMET_STACK } = require('./lib/opencometMeta');
const { getLlmConfig, createLlmClient, probeLlm } = require('./lib/llmProvider');
const { playwrightBrowserName } = require('./lib/playwrightBrowser');
const { appendSession, listSessions } = require('./lib/agentMemory');
const { partitionActions } = require('./lib/approvalGuard');
const { launchPlaywrightBrowser } = require('./lib/playwrightBrowser');
const {
  capAssistHtml,
  formatPageOutline,
  jsonBodyLimit,
} = require('./lib/pageOutline');
const { describeScreenshot, visionModel } = require('./lib/visionLlm');
const { isGoogleSearchUrl, GOOGLE_ASSIST_HINT, normalizeAssistActions } = require('./lib/googlePage');
const { saveTabScreenshot } = require('./lib/saveTabScreenshot');

const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const llmConfig = getLlmConfig();
const callLlm = createLlmClient(llmConfig);

app.use(express.json({ limit: jsonBodyLimit() }));

app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error:
        'Page HTML is too large. Reload the tab and try again — the extension trims DOM automatically on the latest build.',
    });
  }
  return next(err);
});
app.use('/screenshots', express.static(SCREENSHOTS_DIR));

app.get('/api/opencomet/stack', (_req, res) => {
  res.json({ product: OPENCOMET_PRODUCT, stack: OPENCOMET_STACK });
});

app.get('/api/health', async (_req, res) => {
  const llm = await probeLlm(llmConfig);
  res.json({
    service: OPENCOMET_PRODUCT.id,
    product: OPENCOMET_PRODUCT.name,
    legacyService: OPENCOMET_PRODUCT.legacyName,
    port: PORT,
    model: llmConfig.model,
    llmProvider: llmConfig.provider,
    llm,
    ollama: llm.provider === 'ollama' ? llm : undefined,
    env: {
      maxAssistSteps: process.env.MAX_ASSIST_STEPS || '8',
      assistActionSettleMs: process.env.ASSIST_ACTION_SETTLE_MS || '400',
      actionTimeoutMs: process.env.ACTION_TIMEOUT_MS || '5000',
      domResponseMaxChars: process.env.DOM_RESPONSE_MAX_CHARS || '100000',
      headless: process.env.HEADLESS !== '0',
      playwrightBrowser: playwrightBrowserName(),
      visionModel: visionModel(),
    },
  });
});

app.get('/api/memory/sessions', (_req, res) => {
  const limit = Number(_req.query.limit) || 30;
  res.json({ sessions: listSessions(limit) });
});

app.use('/lib', express.static(path.join(__dirname, 'lib')));
app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', (socket) => {
  console.log('Client connected');
  socket.on('disconnect', () => console.log('Client disconnected'));
});

const StateAnnotation = Annotation.Root({
  task: Annotation(),
  tool: Annotation(),
  url: Annotation(),
  beforeDom: Annotation(),
  afterDom: Annotation(),
  analysis: Annotation(),
  actions: Annotation(),
  step: Annotation({ reducer: (a, b) => (a ?? 0) + (b ?? 1) }), // Track steps for multi-step tasks
});

async function parseTask(state) {
  if (state.beforeDom) {
    return {
      url: state.url || '',
      tool: 'extension',
      step: state.step ?? 1,
    };
  }

  const task = state.task ?? '';
  const prompt = `
    Analyze the following user task for a browser assistant.
    User Task: "${task}"
    
    Extract:
    1. url (if mentioned, otherwise null)
    2. actionType (e.g., "edit", "style", "analyze", "click", "navigate")
    3. tool (default to "playwright")
    
    Return ONLY a JSON object: {"url": "...", "actionType": "...", "tool": "..."}
  `;
  
  const extracted = await callLlm(prompt);
  const url = extracted?.url || 'https://example.com';
  const tool = extracted?.tool || 'playwright';
  
  io.emit('update', { stage: 'parse', message: `AI Intent: ${extracted?.actionType || 'General Task'}` });
  return { url, tool, step: 1 };
}

async function executeBrowser(state) {
  if (state.beforeDom) return {}; // Skip if extension provided DOM
  const { url, tool } = state;
  let browser;
  let beforeDom = '';
  try {
    if (tool === 'playwright') {
      browser = await launchPlaywrightBrowser({ headless: process.env.HEADLESS !== '0' });
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });
      beforeDom = await page.evaluate(() => document.documentElement.outerHTML);
    }
  } finally {
    if (browser) await browser.close();
  }
  return { beforeDom };
}

async function decideActions(state) {
  const { task, beforeDom, step, url: pageUrl } = state;
  const googleHint = isGoogleSearchUrl(pageUrl) ? GOOGLE_ASSIST_HINT : '';

  const prompt = `
    You are a Browser Assistant. Based on the User Task and the provided page outline / DOM snippet, decide on the next actions.
    This is step ${step}.
    Current page URL: ${pageUrl || '(unknown)'}
    ${googleHint}
    
    For describe/summarize/explain tasks: set "done": true, return actions: [], and put the full description in "reasoning" using only the page outline and DOM below. Never mention APIs, endpoints, screenshots, or other tools.
    
    User Task: "${task}"
    Page context (outline + DOM, may be truncated): ${(beforeDom || '').substring(0, 12000)}...
    
    Available Actions:
    1. {"type": "inject-css", "value": "CSS_CODE"}
    2. {"type": "modify-dom", "selector": "CSS_SELECTOR", "text": "NEW_TEXT"}
    3. {"type": "click", "selector": "CSS_SELECTOR"}
    4. {"type": "press", "selector": "CSS_SELECTOR", "key": "Enter"}
    5. {"type": "scroll", "selector": "CSS_SELECTOR"} OR {"type": "scroll", "y": 500} OR {"type": "scroll", "to": "bottom"|"top"}
    6. {"type": "navigate", "url": "URL"}
    ${BROWSER_ACTION_RULES}
    
    Return a JSON object with:
    - "actions": An array of actions to perform NOW.
    - "done": true if the task is fully complete, false if more steps might be needed.
    - "reasoning": Brief explanation of your choice.
    
    Example: {"actions": [{"type": "click", "selector": "#submit"}], "done": false, "reasoning": "Clicking submit to proceed to next page."}
  `;
  
  const response = await callLlm(prompt);
  const proposed = response?.actions || [];
  const { approved, blocked } = partitionActions(proposed);
  if (blocked.length > 0) {
    io.emit('update', {
      stage: 'skip',
      message: `Blocked ${blocked.length} sensitive action(s) for extension assist`,
      actions: blocked,
    });
  }
  const done = response?.done ?? true;

  io.emit('update', { stage: 'decide', actions: approved, reasoning: response?.reasoning });
  return {
    actions: approved,
    analysis: {
      done,
      reasoning: response?.reasoning,
      blockedActions: blocked.length ? blocked : undefined,
    },
  };
}

async function analyzeResults(state) {
  const { actions, analysis } = state;
  io.emit('update', { stage: 'analyze', analysis });
  return { analysis };
}

const graph = new StateGraph(StateAnnotation)
  .addNode('parseTask', parseTask)
  .addNode('executeBrowser', executeBrowser)
  .addNode('decideActions', decideActions)
  .addNode('analyzeResults', analyzeResults)
  .addEdge(START, 'parseTask')
  .addEdge('parseTask', 'executeBrowser')
  .addEdge('executeBrowser', 'decideActions')
  .addEdge('decideActions', 'analyzeResults')
  .addEdge('analyzeResults', END);

const memory = new MemorySaver();
const runnableGraph = graph.compile({ checkpointer: memory });

app.post('/analyze', async (req, res) => {
  const { task } = req.body;
  if (!task) return res.status(400).json({ error: 'Task required' });

  try {
    const result = await runAnalyzeMultiStep({
      task,
      callOllama: callLlm,
      emit: (payload) => io.emit('update', payload),
      screenshotsDir: SCREENSHOTS_DIR,
    });
    const session = appendSession({
      kind: 'analyze',
      task,
      url: result.url,
      done: result.analysis?.done,
      steps: result.steps?.length ?? 0,
    });
    res.json({
      url: result.url,
      intentUrl: result.intentUrl,
      screenshots: result.screenshots,
      beforeDom: result.beforeDom,
      domTruncated: result.domTruncated,
      domLength: result.domLength,
      analysis: result.analysis,
      actions: result.actions,
      steps: result.steps,
      sessionId: session.id,
    });
  } catch (error) {
    console.error('Analyze Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/assist/vision', async (req, res) => {
  const { task, imageBase64, url, outline } = req.body;
  if (!imageBase64) {
    return res.status(400).json({ error: 'imageBase64 required (PNG screenshot)' });
  }
  if (!task?.trim()) {
    return res.status(400).json({ error: 'Task required' });
  }

  try {
    const saved = saveTabScreenshot(SCREENSHOTS_DIR, imageBase64);
    const outlineText = formatPageOutline(outline);
    const { description, model } = await describeScreenshot({
      task: task.trim(),
      imageBase64,
      url: url || '',
      outlineText,
    });

    const session = appendSession({
      kind: 'assist-vision',
      task: task.trim(),
      url: url || '',
      done: true,
      visionModel: model,
    });

    io.emit('update', {
      stage: 'screenshots',
      phase: 'tab',
      url: url || '',
      ...saved,
      publicPath: saved.publicPath,
    });

    res.json({
      analysis: { done: true, reasoning: description },
      actions: [],
      sessionId: session.id,
      screenshot: {
        path: saved.publicPath,
        capturedAt: saved.capturedAt,
      },
      visionModel: model,
    });
  } catch (error) {
    console.error('Assist vision Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/assist', async (req, res) => {
  const { task, html, url, outline, visionContext } = req.body;
  if (!task) return res.status(400).json({ error: 'Task required' });

  try {
    const capped = capAssistHtml(html || '');
    const outlineBlock = formatPageOutline(outline);
    const visionBlock =
      typeof visionContext === 'string' && visionContext.trim()
        ? `Visual context from screenshot (supplementary):\n${visionContext.trim()}\n\n`
        : '';
    const beforeDom = `${visionBlock}${outlineBlock ? `${outlineBlock}\n\n--- DOM snippet ---\n${capped.html}` : capped.html}`;

    const config = { configurable: { thread_id: `assist-${Date.now()}` } };
    const result = await runnableGraph.invoke({
      task,
      beforeDom,
      url: url || '',
    }, config);
    const session = appendSession({
      kind: 'assist',
      task,
      url: url || '',
      done: result.analysis?.done,
    });
    const actions = normalizeAssistActions(result.actions, url, task);

    res.json({
      analysis: result.analysis,
      actions,
      sessionId: session.id,
      domTruncated: capped.domTruncated,
      domLength: capped.domLength,
    });
  } catch (error) {
    console.error('Assist Error:', error);
    res.status(500).json({ error: error.message });
  }
});

server.listen(PORT, async () => {
  const vision = visionModel();
  const llm = await probeLlm(llmConfig);
  const visionReady = llm.models?.some((name) => name.includes(vision));
  console.log(
    `${OPENCOMET_PRODUCT.name} API (${llmConfig.provider} · ${llmConfig.model}) on port ${PORT}`
  );
  console.log(`Vision model: ${vision}${visionReady ? '' : ' (not in ollama list — run ollama pull ' + vision + ')'}`);
});
