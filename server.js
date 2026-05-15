const {
  StateGraph,
  Annotation,
  MemorySaver,
  START,
  END,
} = require('@langchain/langgraph');
const puppeteer = require('puppeteer');
const { chromium } = require('playwright');
const { Builder, Key } = require('selenium-webdriver');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const diff = require('diff');
const fs = require('fs');
const path = require('path');
const { runAnalyzeMultiStep } = require('./lib/runAnalyzeMultiStep');

const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const OLLAMA_URL = 'http://localhost:11434/api/generate';
const MODEL = 'llama3.2';

app.use(express.json());
app.use('/screenshots', express.static(SCREENSHOTS_DIR));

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

async function callOllama(prompt) {
  try {
    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        prompt: prompt,
        stream: false,
        format: 'json'
      })
    });
    if (!response.ok) throw new Error(`Ollama error: ${response.statusText}`);
    const data = await response.json();
    return JSON.parse(data.response);
  } catch (error) {
    console.error('Ollama Error:', error);
    return null;
  }
}

async function parseTask(state) {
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
  
  const extracted = await callOllama(prompt);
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
      browser = await chromium.launch({ headless: process.env.HEADLESS !== '0' });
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
  const { task, beforeDom, step } = state;
  
  const prompt = `
    You are a Browser Assistant. Based on the User Task and the provided DOM snippet, decide on the next actions.
    This is step ${step}.
    
    User Task: "${task}"
    DOM Snippet (simplified): ${(beforeDom || '').substring(0, 8000)}...
    
    Available Actions:
    1. {"type": "inject-css", "value": "CSS_CODE"}
    2. {"type": "modify-dom", "selector": "CSS_SELECTOR", "text": "NEW_TEXT"}
    3. {"type": "click", "selector": "CSS_SELECTOR"}
    4. {"type": "navigate", "url": "URL"}
    
    Return a JSON object with:
    - "actions": An array of actions to perform NOW.
    - "done": true if the task is fully complete, false if more steps might be needed.
    - "reasoning": Brief explanation of your choice.
    
    Example: {"actions": [{"type": "click", "selector": "#submit"}], "done": false, "reasoning": "Clicking submit to proceed to next page."}
  `;
  
  const response = await callOllama(prompt);
  const actions = response?.actions || [];
  const done = response?.done ?? true;
  
  io.emit('update', { stage: 'decide', actions, reasoning: response?.reasoning });
  return { actions, analysis: { done, reasoning: response?.reasoning } };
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
      callOllama,
      emit: (payload) => io.emit('update', payload),
    });
    res.json({
      url: result.url,
      beforeDom: result.beforeDom,
      analysis: result.analysis,
      actions: result.actions,
      steps: result.steps,
    });
  } catch (error) {
    console.error('Analyze Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/assist', async (req, res) => {
  const { task, html, url } = req.body;
  if (!task) return res.status(400).json({ error: 'Task required' });

  try {
    const config = { configurable: { thread_id: `assist-${Date.now()}` } };
    const result = await runnableGraph.invoke({ 
      task, 
      beforeDom: html,
      url: url || '' 
    }, config);
    res.json({
      analysis: result.analysis,
      actions: result.actions
    });
  } catch (error) {
    console.error('Assist Error:', error);
    res.status(500).json({ error: error.message });
  }
});

server.listen(PORT, () =>
  console.log(`Browser Assistant Swarm API (Ollama) on port ${PORT}`)
);
