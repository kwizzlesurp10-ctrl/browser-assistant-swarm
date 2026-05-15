const { chromium } = require('playwright');
const { applyPlaywrightAction } = require('./applyPlaywrightAction');

const DEFAULT_MAX_STEPS = 8;

function maxSteps() {
  const n = Number(process.env.MAX_ASSIST_STEPS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 20) : DEFAULT_MAX_STEPS;
}

async function extractIntent(callOllama, task) {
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
  return {
    url: extracted?.url || 'https://example.com',
    tool: extracted?.tool || 'playwright',
    actionType: extracted?.actionType,
  };
}

async function decideNext(callOllama, task, beforeDom, step) {
  const prompt = `
    You are a Browser Assistant. Based on the User Task and the provided DOM snippet, decide on the next actions.
    This is step ${step} of a multi-step flow; you may return done:false when further page changes are needed after actions run.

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
  `;
  const response = await callOllama(prompt);
  const actions = Array.isArray(response?.actions) ? response.actions : [];
  const done = response?.done !== false;
  return {
    actions,
    done,
    reasoning: response?.reasoning,
  };
}

function settleMs() {
  const n = Number(process.env.ASSIST_ACTION_SETTLE_MS);
  return Number.isFinite(n) && n >= 0 ? n : 400;
}

/**
 * @param {object} opts
 * @param {string} opts.task
 * @param {(prompt: string) => Promise<object|null>} opts.callOllama
 * @param {(payload: object) => void} [opts.emit]
 * @param {boolean} [opts.headless]
 */
async function runAnalyzeMultiStep(opts) {
  const { task, callOllama, emit, headless = process.env.HEADLESS !== '0' } = opts;
  const intent = await extractIntent(callOllama, task);
  emit?.({ stage: 'parse', message: `AI Intent: ${intent.actionType || 'General Task'}` });

  if (intent.tool !== 'playwright') {
    return {
      url: intent.url,
      beforeDom: '',
      analysis: {
        done: true,
        reasoning: `Multi-step /analyze loop currently supports playwright only (got ${intent.tool}).`,
      },
      actions: [],
      steps: [],
    };
  }

  const browser = await chromium.launch({ headless });
  const stepLog = [];
  let lastAnalysis = { done: true, reasoning: '' };
  let lastActions = [];
  let beforeDom = '';

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(intent.url, { waitUntil: 'networkidle' });
    beforeDom = await page.content();

    const limit = maxSteps();
    for (let step = 1; step <= limit; step++) {
      const decision = await decideNext(callOllama, task, beforeDom, step);
      lastActions = decision.actions;
      lastAnalysis = {
        done: decision.done,
        reasoning: decision.reasoning,
      };

      emit?.({
        stage: 'decide',
        step,
        actions: lastActions,
        reasoning: decision.reasoning,
      });

      stepLog.push({
        step,
        actions: lastActions,
        done: decision.done,
        reasoning: decision.reasoning,
      });

      for (const action of lastActions) {
        await applyPlaywrightAction(page, action);
      }

      if (decision.done) break;

      await new Promise((r) => setTimeout(r, settleMs()));
      beforeDom = await page.content();

      if (lastActions.length === 0) break;
    }

    emit?.({ stage: 'analyze', analysis: lastAnalysis, steps: stepLog.length });
    return {
      url: intent.url,
      beforeDom,
      analysis: lastAnalysis,
      actions: lastActions,
      steps: stepLog,
    };
  } finally {
    await browser.close();
  }
}

module.exports = { runAnalyzeMultiStep, extractIntent, decideNext, maxSteps };
