# Snapshots Directory

This directory contains snapshots of your code for AI interactions. Each snapshot is a markdown file that includes relevant code context and project structure information.

## What's included in snapshots?
- Selected code files and their contents
- Project structure (if enabled)
- Your prompt/question for the AI

## Configuration
You can customize snapshot behavior in `config.json`.
// package.json (Run: npm init -y && npm install langgraph@^0.2.3 puppeteer@^23.1.0 playwright@^1.42.0 selenium-webdriver@^4.41.0 express@^4.19.2 socket.io@^4.7.5 diff@^5.2.0)
// {
//   "name": "domanalyzer-swarm-v4",
//   "version": "4.0.0",
//   "main": "server.js",
//   "dependencies": {
//     "langgraph": "^0.2.3",
//     "puppeteer": "^23.1.0",
//     "playwright": "^1.42.0",
//     "selenium-webdriver": "^4.41.0",
//     "express": "^4.19.2",
//     "socket.io": "^4.7.5",
//     "diff": "^5.2.0"
//   },
//   "scripts": {
//     "start": "node server.js"
//   }
// }

const { StateGraph, END, MemorySaver } = require('langgraph');
const puppeteer = require('puppeteer');
const { chromium } = require('playwright');
const { Builder, Key } = require('selenium-webdriver');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const diff = require('diff');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use('/screenshots', express.static('screenshots'));

io.on('connection', (socket) => {
  console.log('Client connected');
  socket.on('disconnect', () => console.log('Client disconnected'));
});

// LangGraph State Definition
const stateSchema = {
  task: '', // Input task
  tool: 'playwright', // Selected tool
  url: '', // Parsed URL
  editAction: '', // Parsed edit
  beforeDom: '',
  afterDom: '',
  visuals: [],
  editsLog: [],
  analysis: {}
};

// Node Functions
async function parseTask(state) {
  // Parse task (enhance with LLM in prod)
  const urlMatch = state.task.match(/on\s+(https?:\/\/[^\s]+)/);
  state.url = urlMatch ? urlMatch[1] : 'https://example.com';
  const editMatch = state.task.match(/edit\s+(.+?)\s*,/);
  state.editAction = editMatch ? editMatch[1] : 'placeholder text';
  const toolMatch = state.task.match(/use\s+(\w+)/);
  state.tool = toolMatch ? toolMatch[1].toLowerCase() : 'playwright';
  io.emit('update', { stage: 'parse', message: `Parsed: ${state.url}, Tool: ${state.tool}` });
  return state;
}

async function executeBrowser(state) {
  let browser, page, driver;
  try {
    if (state.tool === 'playwright') {
      browser = await chromium.launch({ headless: false });
      const context = await browser.newContext();
      page = await context.newPage();
      await page.goto(state.url, { waitUntil: 'networkidle2' });
      state.beforeDom = await page.evaluate(() => document.documentElement.outerHTML);
      await page.screenshot({ path: 'screenshots/before.png' });
      // Edit example
      await page.evaluate((edit) => {
        const input = document.querySelector('input');
        if (input) input.placeholder = `Edited: ${edit}`;
      }, state.editAction);
      // Keyboard shortcut
      await page.keyboard.down('Control');
      await page.keyboard.press('KeyA');
      await page.keyboard.up('Control');
      state.afterDom = await page.evaluate(() => document.documentElement.outerHTML);
      await page.screenshot({ path: 'screenshots/after.png' });
    } else if (state.tool === 'puppeteer') {
      browser = await puppeteer.launch({ headless: false });
      page = await browser.newPage();
      await page.goto(state.url, { waitUntil: 'networkidle2' });
      state.beforeDom = await page.evaluate(() => document.documentElement.outerHTML);
      await page.screenshot({ path: 'screenshots/before.png' });
      await page.evaluate((edit) => {
        const input = document.querySelector('input');
        if (input) input.placeholder = `Edited: ${edit}`;
      }, state.editAction);
      await page.keyboard.down('Control');
      await page.keyboard.press('A');
      await page.keyboard.up('Control');
      state.afterDom = await page.evaluate(() => document.documentElement.outerHTML);
      await page.screenshot({ path: 'screenshots/after.png' });
    } else if (state.tool === 'selenium') {
      driver = await new Builder().forBrowser('chrome').build();
      await driver.get(state.url);
      state.beforeDom = await driver.executeScript('return document.documentElement.outerHTML');
      await driver.takeScreenshot().then(data => require('fs').writeFileSync('screenshots/before.png', Buffer.from(data, 'base64')));
      await driver.executeScript(`document.querySelector('input').placeholder = 'Edited: ${state.editAction}'`);
      const actions = driver.actions();
      await actions.keyDown(Key.CONTROL).sendKeys('a').keyUp(Key.CONTROL).perform();
      state.afterDom = await driver.executeScript('return document.documentElement.outerHTML');
      await driver.takeScreenshot().then(data => require('fs').writeFileSync('screenshots/after.png', Buffer.from(data, 'base64')));
    }
    state.visuals = ['screenshots/before.png', 'screenshots/after.png'];
    io.emit('update', { stage: 'execute', visuals: state.visuals });
  } finally {
    if (browser) await browser.close();
    if (driver) await driver.quit();
  }
  return state;
}

async function analyzeResults(state) {
  state.editsLog = diff.diffLines(state.beforeDom, state.afterDom);
  state.analysis = {
    dom_changes: state.editsLog.filter(part => part.added || part.removed),
    performance: {}, // Placeholder; fetch metrics
    suggestions: ['Enhance with AI selectors'] // LLM-enhance
  };
  io.emit('update', { stage: 'analyze', analysis: state.analysis });
  console.log('Session logged for billing'); // Monetization
  return state;
}

// Build Graph
const graph = new StateGraph(stateSchema)
  .addNode('parseTask', parseTask)
  .addNode('executeBrowser', executeBrowser)
  .addNode('analyzeResults', analyzeResults)
  .addEdge('parseTask', 'executeBrowser')
  .addEdge('executeBrowser', 'analyzeResults')
  .addEdge('analyzeResults', END);

const memory = new MemorySaver();
const runnableGraph = graph.compile({ checkpointer: memory });

// API Endpoint
app.post('/analyze', async (req, res) => {
  const { task } = req.body;
  if (!task) return res.status(400).json({ error: 'Task required' });

  try {
    const initialState = { task };
    const config = { configurable: { thread_id: 'dom-thread' } }; // Persistent state
    const result = await runnableGraph.invoke(initialState, config);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

server.listen(PORT, () => console.log(`DOMAnalyzer Swarm v4.0 (LangGraph) on port ${PORT}`));

// Usage: curl -X POST http://localhost:3000/analyze -H "Content-Type: application/json" -d '{"task": "Test form on https://example.com, edit CSS, demo visually, use playwright"}'
// Upsell: Add /premium for graph visualizations (mermaid dep) at $89/mo