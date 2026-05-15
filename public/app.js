import { mountDomNavigator } from './domNavigator.js';

const $ = (id) => document.getElementById(id);

/** @type {() => void} */
let domNavTeardown = () => {};
/** @type {string | null} */
let selectedDomSelector = null;

const PRESETS = [
  {
    label: 'Example.com style',
    task:
      'On https://example.com, use inject-css only: h1 { border: 3px solid red; font-size: 2.5rem; } then mark done. use playwright',
    url: 'https://example.com',
  },
  {
    label: 'Form smoke',
    task: 'On https://example.com, find inputs and describe them, use playwright',
    url: 'https://example.com',
  },
  {
    label: 'Navigate + click',
    task: 'On https://example.com, click the More information link if present, use playwright',
    url: 'https://example.com',
  },
];

const HISTORY_KEY = 'bas-run-history';
const MAX_HISTORY = 40;

/** @type {AbortController | null} */
let analyzeAbort = null;
/** @type {AbortController | null} */
let assistAbort = null;

/** @type {object | null} */
let lastResponse = null;
let logFilter = 'all';

const liveLog = $('live-log');

function setPill(id, text, state) {
  const el = $(id);
  el.textContent = text;
  el.className = 'pill' + (state ? ` ${state}` : '');
}

function logLine(stage, text) {
  const line = document.createElement('div');
  line.className = 'log-line';
  line.dataset.stage = stage;
  const t = new Date().toLocaleTimeString();
  line.textContent = `[${t}] ${stage}: ${text}`;
  liveLog.appendChild(line);
  liveLog.scrollTop = liveLog.scrollHeight;
  applyLogFilter();
}

function applyLogFilter() {
  liveLog.querySelectorAll('.log-line').forEach((line) => {
    const stage = line.dataset.stage || '';
    const show =
      logFilter === 'all' ||
      stage === logFilter ||
      (logFilter === 'error' && stage === 'error') ||
      (logFilter === 'screenshots' && stage === 'screenshots');
    line.classList.toggle('hidden', !show);
  });
}

function buildTaskWithUrl(task, urlOverride) {
  const url = urlOverride.trim();
  if (!url) return task;
  if (/https?:\/\//i.test(task)) return task;
  return `On ${url}, ${task}`;
}

function renderPresets() {
  const row = $('analyze-presets');
  PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset';
    btn.textContent = p.label;
    btn.addEventListener('click', () => {
      $('task-analyze').value = p.task;
      $('url-analyze').value = p.url || '';
    });
    row.appendChild(btn);
  });
}

function setRunning(kind, running) {
  const progress = $(`progress-${kind}`);
  const cancel = $(`cancel-${kind}`);
  const run = $(`run-${kind}`);
  progress.classList.toggle('hidden', !running);
  progress.setAttribute('aria-hidden', running ? 'false' : 'true');
  cancel.disabled = !running;
  run.disabled = running;
}

function renderSteps(steps) {
  const list = $('steps-timeline');
  const empty = $('steps-empty');
  list.innerHTML = '';
  if (!steps?.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  steps.forEach((s) => {
    const li = document.createElement('li');
    const title = document.createElement('p');
    title.className = 'step-title';
    title.textContent = `Step ${s.step}`;
    const meta = document.createElement('p');
    meta.className = 'step-meta';
    meta.textContent = s.done ? 'Complete' : 'Continuing…';
    const reason = document.createElement('p');
    reason.className = 'hint';
    reason.textContent = s.reasoning || '(no reasoning)';
    const actions = document.createElement('pre');
    actions.className = 'code';
    actions.textContent = JSON.stringify(s.actions || [], null, 2);
    li.append(title, meta, reason, actions);
    list.appendChild(li);
  });
}

function renderActions(data) {
  const list = $('actions-list');
  const empty = $('actions-empty');
  const box = $('analysis-box');
  list.innerHTML = '';

  const actions = data?.actions || [];
  const flat = Array.isArray(data?.steps)
    ? data.steps.flatMap((s) => s.actions || [])
    : actions;

  const items = flat.length ? flat : actions;
  if (!items.length) {
    empty.classList.remove('hidden');
    box.classList.add('hidden');
    return;
  }
  empty.classList.add('hidden');
  items.forEach((a) => {
    const li = document.createElement('li');
    li.textContent = JSON.stringify(a);
    list.appendChild(li);
  });

  const analysis = data?.analysis;
  if (analysis) {
    box.classList.remove('hidden');
    $('analysis-reasoning').textContent = analysis.reasoning || '—';
    $('analysis-done').textContent = `done: ${String(analysis.done)}`;
  } else {
    box.classList.add('hidden');
  }
}

function pickDomHtml(data) {
  const after = data?.afterDom?.trim();
  const before = data?.beforeDom?.trim();
  return after || before || '';
}

function setDomCopySelector(selector) {
  selectedDomSelector = selector;
  const btn = $('dom-copy-selector');
  if (!btn) return;
  btn.disabled = !selector;
}

function remountDomNavigator() {
  const root = $('dom-nav-root');
  if (!root || !lastResponse) return;
  const html = pickDomHtml(lastResponse);
  const filter = $('dom-filter')?.value || '';
  domNavTeardown();
  domNavTeardown = mountDomNavigator(root, { html, filter });
}

function renderDom(data) {
  const dom = pickDomHtml(data);
  $('dom-preview').textContent = dom || '(empty)';
  const chars = dom.length;
  const parts = [];
  if (chars) {
    const lenLabel = data.domTruncated && data.domLength
      ? `${chars.toLocaleString()} chars shown (${Number(data.domLength).toLocaleString()} total, truncated)`
      : `${chars.toLocaleString()} chars`;
    parts.push(lenLabel);
  }
  if (data.url) parts.push(data.url);
  if (data.intentUrl && data.intentUrl !== data.url) {
    parts.push(`started at ${data.intentUrl}`);
  }
  $('dom-meta').textContent = parts.join(' · ');
  setDomCopySelector(null);
  remountDomNavigator();
}

/** @type {string | null} */
let lastResultUrl = null;

function renderResult(data) {
  lastResponse = data;
  $('result-json').textContent = JSON.stringify(data, null, 2);
  renderSteps(data?.steps);
  renderActions(data);
  renderDom(data);
  refreshScreenshots(data?.screenshots);
  setResultPageUrl(data?.url || null);
}

/**
 * @param {{ before?: string; after?: string; capturedAt?: number } | undefined} screenshots
 */
function refreshScreenshots(screenshots) {
  const ts = screenshots?.capturedAt || Date.now();
  const beforeBase = screenshots?.before || '/screenshots/before.png';
  const afterBase = screenshots?.after || '/screenshots/after.png';
  updateShotElement('shot-before', 'link-before', beforeBase, ts);
  updateShotElement('shot-after', 'link-after', afterBase, ts);
}

/**
 * @param {string} imgId
 * @param {string} linkId
 * @param {string} basePath
 * @param {number} cacheKey
 */
function updateShotElement(imgId, linkId, basePath, cacheKey) {
  const bust = `${basePath}?v=${cacheKey}`;
  const img = $(imgId);
  const link = $(linkId);
  img.onload = () => {
    img.classList.remove('shot-missing');
    img.style.display = '';
  };
  img.onerror = () => {
    img.classList.add('shot-missing');
  };
  img.src = bust;
  if (link) link.href = bust;
}

/**
 * @param {string | null} url
 */
function setResultPageUrl(url) {
  lastResultUrl = url && /^https?:\/\//i.test(url) ? url : null;
  const link = $('open-result-tab');
  if (!link) return;
  if (lastResultUrl) {
    link.href = lastResultUrl;
    link.removeAttribute('aria-disabled');
    link.classList.remove('disabled');
  } else {
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', 'true');
    link.classList.add('disabled');
  }
}

function shouldOpenResultTab() {
  const box = $('open-result-tab-checkbox');
  return !box || box.checked;
}

/**
 * Open the result URL only after analyze finishes (never during the run).
 * @param {string} url
 * @returns {boolean}
 */
function openResultInNewTab(url) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (opened) {
    logLine('analyze', `Opened ${url} in a new tab`);
    return true;
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  logLine(
    'error',
    'Pop-up blocked — click “Open result page” in the sidebar or allow pop-ups for this site'
  );
  return false;
}

function onAnalyzeComplete(data) {
  setResultPageUrl(data?.url || null);
  refreshScreenshots(data?.screenshots);
  if (data?.url && shouldOpenResultTab()) {
    openResultInNewTab(data.url);
  }
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveHistory(entry) {
  const list = loadHistory();
  list.unshift(entry);
  localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(list.slice(0, MAX_HISTORY))
  );
  renderHistory();
}

function renderHistory() {
  const list = $('history-list');
  const empty = $('history-empty');
  const items = loadHistory();
  list.innerHTML = '';
  empty.classList.toggle('hidden', items.length > 0);
  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="hist-type">${item.type}</span>
      <p class="hist-task">${escapeHtml(item.task)}</p>
      <span class="hist-time">${item.time}</span>
    `;
    li.addEventListener('click', () => {
      renderResult(item.response);
      if (item.type === 'analyze') {
        $('task-analyze').value = item.task;
        switchTab('analyze');
      } else {
        $('task-assist').value = item.task;
        switchTab('assist');
      }
    });
    list.appendChild(li);
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function switchTab(tab) {
  document.querySelectorAll('.tabs .tab').forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  ['analyze', 'assist', 'history', 'api'].forEach((name) => {
    $(`panel-${name}`).classList.toggle('hidden', name !== tab);
  });
}

function switchResultView(view) {
  document.querySelectorAll('.subtab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  ['json', 'steps', 'actions', 'dom'].forEach((name) => {
    $(`view-${name}`).classList.toggle('hidden', name !== view);
  });
}

async function fetchHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    setPill('pill-api', 'API online', 'ok');
    $('health-json').textContent = JSON.stringify(data, null, 2);

    const env = $('env-dl');
    env.innerHTML = `
      <dt>Model</dt><dd>${escapeHtml(data.model)}</dd>
      <dt>Port</dt><dd>${data.port}</dd>
      <dt>Max steps</dt><dd>${escapeHtml(data.env?.maxAssistSteps)}</dd>
      <dt>Headless</dt><dd>${data.env?.headless}</dd>
    `;

    const llm = data.llm || data.ollama;
    const provider = data.llmProvider || llm?.provider || 'ollama';

    const meta = $('api-meta');
    meta.innerHTML = `
      <dt>Product</dt><dd>${escapeHtml(data.product || 'OpenComet')}</dd>
      <dt>Service</dt><dd>${escapeHtml(data.service)}</dd>
      <dt>LLM</dt><dd>${provider} · ${llm?.ok ? 'reachable' : 'unreachable'}</dd>
      <dt>Stack</dt><dd><code>GET /api/opencomet/stack</code></dd>
    `;

    if (llm?.ok) {
      const ready = llm.modelReady;
      setPill(
        'pill-ollama',
        ready ? `${provider} · ${data.model}` : `${provider} · model missing`,
        ready ? 'ok' : 'warn'
      );
    } else {
      setPill('pill-ollama', `${provider} offline`, 'err');
    }
    return data;
  } catch {
    setPill('pill-api', 'API error', 'err');
    setPill('pill-ollama', 'Ollama ?', 'err');
    return null;
  }
}

/**
 * @param {string} path
 * @param {object} body
 * @param {string} kind
 * @param {AbortSignal} signal
 */
async function postJson(path, body, kind, signal) {
  const statusEl = $(`status-${kind}`);
  statusEl.textContent = 'Running…';
  statusEl.className = 'run-status running';
  setRunning(kind, true);
  $('result-json').textContent = '{}';

  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    const data = await res.json().catch(() => ({}));
    renderResult(data);
    if (!res.ok) throw new Error(data.error || res.statusText);
    statusEl.textContent = 'Done';
    statusEl.className = 'run-status ok';
    if (path === '/analyze') onAnalyzeComplete(data);
    saveHistory({
      type: kind,
      task: body.task,
      time: new Date().toLocaleString(),
      response: data,
    });
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      statusEl.textContent = 'Cancelled';
      statusEl.className = 'run-status';
      logLine('error', 'Request cancelled');
    } else {
      statusEl.textContent = err.message || 'Request failed';
      statusEl.className = 'run-status err';
      logLine('error', statusEl.textContent);
    }
    throw err;
  } finally {
    setRunning(kind, false);
    if (kind === 'analyze') analyzeAbort = null;
    if (kind === 'assist') assistAbort = null;
  }
}

function wireTabs() {
  document.querySelectorAll('.tabs .tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('.subtab').forEach((btn) => {
    btn.addEventListener('click', () => switchResultView(btn.dataset.view));
  });
}

function wireSocket() {
  const socket = io();
  socket.on('connect', () => {
    setPill('pill-socket', 'Socket connected', 'ok');
    logLine('parse', 'Socket connected');
  });
  socket.on('disconnect', () => {
    setPill('pill-socket', 'Socket disconnected', 'warn');
    logLine('error', 'Socket disconnected');
  });
  socket.on('update', (payload) => {
    const stage = payload.stage || 'update';
    if (stage === 'screenshots') {
      refreshScreenshots(payload);
      const label =
        payload.phase === 'after'
          ? `After screenshot · ${payload.url || ''}`
          : 'Before screenshot captured';
      logLine('screenshots', label.trim());
      if (payload.phase === 'after' && payload.url) {
        setResultPageUrl(payload.url);
      }
      return;
    }
    const detail =
      payload.message ||
      payload.reasoning ||
      (payload.actions ? JSON.stringify(payload.actions) : JSON.stringify(payload));
    logLine(stage, String(detail).slice(0, 500));
  });
}

function wireAnalyze() {
  $('run-analyze').addEventListener('click', async () => {
    let task = $('task-analyze').value.trim();
    if (!task) {
      $('status-analyze').textContent = 'Enter a task';
      $('status-analyze').className = 'run-status err';
      return;
    }
    task = buildTaskWithUrl(task, $('url-analyze').value);
    analyzeAbort = new AbortController();
    await postJson('/analyze', { task }, 'analyze', analyzeAbort.signal);
  });

  $('cancel-analyze').addEventListener('click', () => analyzeAbort?.abort());

  $('task-analyze').addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') $('run-analyze').click();
  });
}

function wireAssist() {
  $('run-assist').addEventListener('click', async () => {
    const task = $('task-assist').value.trim();
    if (!task) {
      $('status-assist').textContent = 'Enter a task';
      $('status-assist').className = 'run-status err';
      return;
    }
    const body = { task };
    const html = $('html-assist').value.trim();
    const url = $('url-assist').value.trim();
    if (html) body.html = html;
    if (url) body.url = url;
    assistAbort = new AbortController();
    await postJson('/assist', body, 'assist', assistAbort.signal);
  });

  $('cancel-assist').addEventListener('click', () => assistAbort?.abort());
}

function wireMisc() {
  $('clear-log').addEventListener('click', () => {
    liveLog.innerHTML = '';
  });

  $('clear-history').addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  $('copy-json').addEventListener('click', async () => {
    await navigator.clipboard.writeText($('result-json').textContent);
    logLine('parse', 'JSON copied');
  });

  document.querySelectorAll('.copy-curl').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ep = btn.dataset.endpoint;
      const task =
        ep === 'analyze'
          ? $('task-analyze').value.trim() || 'open https://example.com'
          : $('task-assist').value.trim() || 'summarize page';
      const simple =
        ep === 'analyze'
          ? `curl -X POST http://localhost:${location.port || 3000}/analyze -H "Content-Type: application/json" -d '${JSON.stringify({ task })}'`
          : `curl -X POST http://localhost:${location.port || 3000}/assist -H "Content-Type: application/json" -d '${JSON.stringify({ task })}'`;
      await navigator.clipboard.writeText(simple);
      logLine('parse', `curl for /${ep} copied`);
    });
  });

  document.querySelectorAll('#log-filters .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#log-filters .chip').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      logFilter = chip.dataset.filter || 'all';
      applyLogFilter();
    });
  });

  const dialog = $('lightbox');
  const lbImg = $('lightbox-img');
  document.querySelectorAll('.shot img').forEach((img) => {
    img.addEventListener('click', (e) => {
      e.preventDefault();
      lbImg.src = img.src;
      dialog.showModal();
    });
  });
  dialog.querySelector('.lightbox-close').addEventListener('click', () => dialog.close());

  $('dom-nav-root')?.addEventListener('dom-nav-select', (e) => {
    const selector = e.detail?.node?.selector;
    setDomCopySelector(selector || null);
  });

  $('dom-filter')?.addEventListener('input', () => {
    remountDomNavigator();
  });

  $('dom-copy-selector')?.addEventListener('click', async () => {
    if (!selectedDomSelector) return;
    try {
      await navigator.clipboard.writeText(selectedDomSelector);
      const btn = $('dom-copy-selector');
      const prev = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => {
        btn.textContent = prev;
      }, 1200);
    } catch {
      logLine('error', 'Could not copy selector');
    }
  });

  $('load-memory')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/memory/sessions?limit=20');
      const data = await res.json();
      $('memory-json').textContent = JSON.stringify(data.sessions || [], null, 2);
    } catch (err) {
      $('memory-json').textContent = String(err.message || err);
    }
  });

  $('dom-toggle-raw')?.addEventListener('click', () => {
    const raw = $('dom-preview');
    const nav = $('dom-nav-root');
    const btn = $('dom-toggle-raw');
    const showRaw = raw.classList.toggle('hidden') === false;
    nav.classList.toggle('hidden', showRaw);
    btn.setAttribute('aria-pressed', showRaw ? 'true' : 'false');
    btn.textContent = showRaw ? 'Tree view' : 'Raw HTML';
  });
}

renderPresets();
wireTabs();
wireSocket();
wireAnalyze();
wireAssist();
wireMisc();
renderHistory();
fetchHealth();
setInterval(fetchHealth, 30000);
