const { applyPlaywrightAction } = require('./applyPlaywrightAction');
const { launchPlaywrightBrowser, playwrightBrowserName } = require('./playwrightBrowser');
const { partitionActions } = require('./approvalGuard');
const { BROWSER_ACTION_RULES } = require('./actionRules');
const { capDom, syncPageState } = require('./pageState');
const { capturePhaseScreenshot, screenshotUrls } = require('./captureScreenshots');
const { dismissBlockingOverlays } = require('./googleSearch');
const path = require('path');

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
    4. {"type": "press", "selector": "CSS_SELECTOR", "key": "Enter"}
    5. {"type": "navigate", "url": "URL"}
    ${BROWSER_ACTION_RULES}

    Example styling task on example.com:
    {"actions":[{"type":"inject-css","value":"h1 { border: 3px solid red; font-size: 2.5rem; }"}],"done":true,"reasoning":"Styled h1 via CSS."}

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
 * @param {string} [opts.screenshotsDir]
 */
async function runAnalyzeMultiStep(opts) {
  const {
    task,
    callOllama,
    emit,
    headless = process.env.HEADLESS !== '0',
    screenshotsDir = path.join(__dirname, '..', 'screenshots'),
  } = opts;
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

  const browser = await launchPlaywrightBrowser({ headless });
  const stepLog = [];
  let lastAnalysis = { done: true, reasoning: '' };
  let lastActions = [];
  let beforeDom = '';
  let finalUrl = intent.url;

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(intent.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissBlockingOverlays(page);
    ({ url: finalUrl, beforeDom } = await syncPageState(page));

    let screenshotCapturedAt = Date.now();
    await capturePhaseScreenshot(page, screenshotsDir, 'before');
    emit?.({
      stage: 'screenshots',
      phase: 'before',
      ...screenshotUrls(screenshotsDir, screenshotCapturedAt),
    });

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

      const { approved, blocked } = partitionActions(lastActions);
      if (blocked.length > 0) {
        emit?.({
          stage: 'skip',
          step,
          message: `Blocked ${blocked.length} sensitive action(s) — set AUTO_APPROVE_SENSITIVE=1 to allow`,
          actions: blocked,
        });
      }

      const actionResults = [];
      for (const action of approved) {
        const result = await applyPlaywrightAction(page, action);
        actionResults.push({ action, ...result });
        if (!result.ok) {
          const message = result.error || result.reason || 'action failed';
          const stage = result.error ? 'error' : 'skip';
          emit?.({ stage, step, action, message });
        }
      }

      stepLog.push({
        step,
        actions: lastActions,
        approvedActions: approved,
        blockedActions: blocked,
        actionResults,
        done: decision.done,
        reasoning: decision.reasoning,
      });

      const hardError = actionResults.find((r) => r.error);
      if (hardError) {
        lastAnalysis = {
          done: true,
          reasoning: `Stopped after error: ${hardError.error}`,
        };
        break;
      }

      if (lastActions.length > 0) {
        await new Promise((r) => setTimeout(r, settleMs()));
        ({ url: finalUrl, beforeDom } = await syncPageState(page));
      }

      if (decision.done) break;
      if (lastActions.length === 0) break;
    }

    await capturePhaseScreenshot(page, screenshotsDir, 'after');
    screenshotCapturedAt = Date.now();
    const screenshots = screenshotUrls(screenshotsDir, screenshotCapturedAt);
    emit?.({
      stage: 'screenshots',
      phase: 'after',
      url: finalUrl,
      ...screenshots,
    });

    emit?.({ stage: 'analyze', analysis: lastAnalysis, steps: stepLog.length });
    const domPayload = capDom(beforeDom);
    return {
      url: finalUrl,
      intentUrl: intent.url,
      screenshots,
      ...domPayload,
      analysis: lastAnalysis,
      actions: lastActions,
      steps: stepLog,
    };
  } finally {
    await browser.close();
  }
}

module.exports = { runAnalyzeMultiStep, extractIntent, decideNext, maxSteps };
