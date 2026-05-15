const chatContainer = document.getElementById('chat-container');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const status = document.getElementById('status');
const backendInput = document.getElementById('backend-base');
const saveBackendBtn = document.getElementById('save-backend');
const backendStatus = document.getElementById('backend-status');

const STORAGE_KEY = 'opencometBackendBase';
const DEFAULT_BACKEND = 'http://localhost:3000';
const MAX_ASSIST_ROUNDS = 12;
let domTrimNoticeShown = false;

function setStatus(line, detail = '') {
  status.innerHTML = detail ? `<strong>${line}</strong> — ${detail}` : `<strong>${line}</strong>`;
}

function setBusy(busy) {
  sendBtn.disabled = busy;
  userInput.disabled = busy;
}

function addMessage(text, isUser = false, variant = '') {
  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${isUser ? 'user-message' : 'ai-message'}${variant ? ` ${variant}` : ''}`;
  msgDiv.textContent = text;
  chatContainer.appendChild(msgDiv);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

function normalizeBase(url) {
  return String(url || DEFAULT_BACKEND).trim().replace(/\/$/, '');
}

async function loadBackendBase() {
  const stored = await chrome.storage.sync.get(STORAGE_KEY);
  const base = normalizeBase(stored[STORAGE_KEY] || DEFAULT_BACKEND);
  backendInput.value = base;
  return base;
}

async function saveBackendBase() {
  const base = normalizeBase(backendInput.value);
  await chrome.storage.sync.set({ [STORAGE_KEY]: base });
  backendInput.value = base;
  backendStatus.textContent = `Saved — ${base}`;
  return base;
}

function assistUrl(base) {
  return `${normalizeBase(base)}/assist`;
}

function visionAssistUrl(base) {
  return `${normalizeBase(base)}/assist/vision`;
}

/**
 * Vision-only describe (no DOM clicks). Action tasks use the DOM loop instead.
 * @param {string} task
 */
function prefersVisionOnly(task) {
  if (typeof taskHasDomActionIntent === 'function' && taskHasDomActionIntent(task)) {
    return false;
  }
  const box = document.getElementById('use-screenshot');
  if (box?.checked) return true;
  return typeof taskPrefersVisionOnly === 'function' && taskPrefersVisionOnly(task);
}

/**
 * Optional screenshot context before DOM actions when checkbox is on.
 * @param {string} task
 */
function wantsVisionContextForActions(task) {
  const box = document.getElementById('use-screenshot');
  return (
    box?.checked &&
    typeof taskHasDomActionIntent === 'function' &&
    taskHasDomActionIntent(task)
  );
}

async function getTargetTabId() {
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  const focused = windows.find((w) => w.focused) || windows[0];
  const tabInWindow = focused?.tabs?.find((t) => t.active);
  if (tabInWindow?.id) return tabInWindow.id;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab?.id;
}

async function requestTabCapture() {
  const tabId = await getTargetTabId();
  const reply = await chrome.runtime.sendMessage({ type: 'opencomet-capture', tabId });
  if (!reply?.ok) {
    throw new Error(reply?.error || 'Could not capture tab screenshot');
  }
  return reply.result;
}

/**
 * @param {string} action
 * @param {object} [extra]
 */
async function requestTabAction(action, extra = {}) {
  const tabId = await getTargetTabId();
  const reply = await chrome.runtime.sendMessage({
    type: 'opencomet-tab',
    tabId,
    action,
    ...extra,
  });
  if (!reply?.ok) {
    throw new Error(reply?.error || 'Could not reach the active tab');
  }
  return reply.result;
}

/**
 * @param {object[]} actions
 */
function actionsNeedLongerWait(actions) {
  return (actions || []).some((a) =>
    ['click', 'navigate', 'press'].includes(a?.type)
  );
}

saveBackendBtn.addEventListener('click', async () => {
  await saveBackendBase();
});

sendBtn.addEventListener('click', async () => {
  const text = userInput.value.trim();
  if (!text || sendBtn.disabled) return;

  addMessage(text, true);
  userInput.value = '';
  setBusy(true);
  setStatus('Working', 'contacting model');

  await runTaskLoop(text);

  setBusy(false);
  setStatus('Ready', 'waiting for input');
  userInput.focus();
});

/**
 * @returns {Promise<string | null>}
 */
async function captureVisionContext(taskText, tab, backendBase) {
  const shot = await requestTabCapture();
  const aiResponse = await fetch(visionAssistUrl(backendBase), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task: `Briefly describe what is visible for navigation: ${taskText}`,
      imageBase64: shot.base64,
      url: tab?.url || shot.url || '',
    }),
  });
  if (!aiResponse.ok) {
    const errBody = await aiResponse.json().catch(() => ({}));
    throw new Error(errBody.error || `Vision error: ${aiResponse.statusText}`);
  }
  const data = await aiResponse.json();
  return data.analysis?.reasoning?.trim() || null;
}

async function runVisionAssist(taskText, tab, backendBase) {
  setStatus('Capture', 'screenshot of visible tab');
  const shot = await requestTabCapture();

  setStatus('Vision', 'describing screenshot');
  const aiResponse = await fetch(visionAssistUrl(backendBase), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task: taskText,
      imageBase64: shot.base64,
      url: tab?.url || shot.url || '',
    }),
  });

  if (!aiResponse.ok) {
    const errBody = await aiResponse.json().catch(() => ({}));
    throw new Error(errBody.error || `Backend error: ${aiResponse.statusText}`);
  }

  const data = await aiResponse.json();
  if (shot.resized) {
    addMessage(
      `Screenshot compressed to ${shot.width}×${shot.height} (${Math.round((shot.byteLength || 0) / 1024)} KB) for the vision model.`,
      false
    );
  }
  if (data.screenshot?.path) {
    addMessage(`Screenshot saved on server: ${data.screenshot.path}`, false);
  }
  if (data.analysis?.reasoning) {
    addMessage(data.analysis.reasoning, false);
  }
}

async function runDomActionLoop(taskText, backendBase, visionContext = null) {
  let isDone = false;
  let round = 0;

  while (!isDone && round < MAX_ASSIST_ROUNDS) {
    round += 1;
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab) throw new Error('No active tab found');

      setStatus(`Step ${round}`, 'reading page DOM');
      const domResponse = await requestTabAction('getDOM');
      const { html, outline, htmlTruncated, htmlLength } = domResponse || {};

      if (!html && !outline?.textSample) throw new Error('Could not retrieve DOM');

      if (htmlTruncated && !domTrimNoticeShown) {
        domTrimNoticeShown = true;
        addMessage(
          `Large page — HTML snapshot trimmed for the model (${Number(htmlLength).toLocaleString()} chars on page).`,
          false
        );
      }

      setStatus(`Step ${round}`, 'planning scroll / click actions');
      const aiResponse = await fetch(assistUrl(backendBase), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: taskText,
          html: html || '',
          outline: outline || null,
          url: tab.url || '',
          visionContext: round === 1 ? visionContext : undefined,
        }),
      });

      if (aiResponse.status === 413) {
        throw new Error(
          'Page is too large for the server — reload the extension and server, then try again.'
        );
      }
      if (!aiResponse.ok) throw new Error(`Backend error: ${aiResponse.statusText}`);

      const data = await aiResponse.json();

      if (data.analysis?.blockedActions?.length) {
        addMessage(
          `Skipped ${data.analysis.blockedActions.length} sensitive action(s) (server guard).`,
          false,
          'error'
        );
      }

      if (data.analysis?.reasoning) {
        addMessage(data.analysis.reasoning, false);
      }

      if (data.actions?.length > 0) {
        setStatus(`Step ${round}`, `running ${data.actions.length} action(s) on tab`);
        await requestTabAction('executeActions', { actions: data.actions });
      }

      isDone = data.analysis ? data.analysis.done : true;

      if (!isDone) {
        const waitMs = actionsNeedLongerWait(data.actions) ? 2500 : 1500;
        setStatus(`Step ${round}`, 'waiting for page to settle');
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    } catch (error) {
      console.error('Loop Error:', error);
      addMessage(`Error: ${error.message}`, false, 'error');
      isDone = true;
    }
  }

  if (!isDone && round >= MAX_ASSIST_ROUNDS) {
    addMessage(`Stopped after ${MAX_ASSIST_ROUNDS} steps — task may need a simpler instruction.`, false, 'error');
  }
}

async function runTaskLoop(taskText) {
  const backendBase = await loadBackendBase();
  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  if (prefersVisionOnly(taskText)) {
    try {
      await runVisionAssist(taskText, activeTab, backendBase);
    } catch (error) {
      console.error('Vision Error:', error);
      addMessage(`Error: ${error.message}`, false, 'error');
    }
    return;
  }

  let visionContext = null;
  if (wantsVisionContextForActions(taskText)) {
    try {
      setStatus('Capture', 'screenshot for visual context');
      visionContext = await captureVisionContext(taskText, activeTab, backendBase);
      if (visionContext) {
        addMessage(`Visual context captured — using DOM to scroll and click.`, false);
      }
    } catch (error) {
      console.warn('Vision context skipped:', error);
      addMessage(`Vision context skipped (${error.message}). Using DOM only.`, false);
    }
  }

  await runDomActionLoop(taskText, backendBase, visionContext);
}

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendBtn.click();
  }
});

loadBackendBase().then((base) => {
  backendStatus.textContent = `Using ${base}`;
});
