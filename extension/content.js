(function initOpenCometContentScript() {
  if (globalThis.__OPENCOMET_ON_MESSAGE__) {
    try {
      chrome.runtime.onMessage.removeListener(globalThis.__OPENCOMET_ON_MESSAGE__);
    } catch {
      /* ignore */
    }
  }

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      globalThis.__OPENCOMET_BF_CACHE_WAKE__ = Date.now();
    }
  });

  /** @param {object} request @param {chrome.runtime.MessageSender} _sender @param {(response?: unknown) => void} sendResponse */
  const onMessage = (request, _sender, sendResponse) => {
    if (request.action === 'ping') {
      sendResponse({ ok: true, bfcacheWake: globalThis.__OPENCOMET_BF_CACHE_WAKE__ || null });
      return false;
    }
    if (request.action === 'getDOM') {
      sendResponse(capturePageForAssist());
      return false;
    }
    if (request.action === 'executeActions') {
      executeActions(request.actions || [])
        .then(() => sendResponse({ success: true }))
        .catch((err) => sendResponse({ success: false, error: String(err.message || err) }));
      return true;
    }
    return false;
  };

  chrome.runtime.onMessage.addListener(onMessage);
  globalThis.__OPENCOMET_ON_MESSAGE__ = onMessage;
  globalThis.__OPENCOMET_CONTENT__ = true;
})();

const ASSIST_HTML_MAX = 100_000;

/**
 * Lightweight page snapshot for /assist (avoids 413 Payload Too Large).
 */
function capturePageForAssist() {
  const rawHtml = document.documentElement.outerHTML;
  const html =
    rawHtml.length > ASSIST_HTML_MAX
      ? `${rawHtml.slice(0, ASSIST_HTML_MAX)}\n<!-- truncated for assist -->`
      : rawHtml;

  const headings = [...document.querySelectorAll('h1, h2, h3')]
    .slice(0, 40)
    .map((el) => ({
      tag: el.tagName,
      text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 200),
    }))
    .filter((h) => h.text);

  const links = [...document.querySelectorAll('a[href]')]
    .slice(0, 30)
    .map((a) => ({
      text: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      href: a.href,
    }))
    .filter((l) => l.href && !l.href.startsWith('javascript:'));

  const interactables = collectInteractables();
  const googleSearchField = getGoogleSearchSelector();

  return {
    html,
    htmlTruncated: rawHtml.length > ASSIST_HTML_MAX,
    htmlLength: rawHtml.length,
    outline: {
      title: document.title,
      url: location.href,
      description:
        document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      headings,
      links,
      interactables,
      googleSearchField: googleSearchField || undefined,
      textSample: (document.body?.innerText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 14_000),
    },
  };
}

/**
 * @returns {{ role: string; text: string; selector: string }[]}
 */
function isGooglePage() {
  return /\.google\./i.test(location.hostname);
}

/**
 * @returns {string | null}
 */
function getGoogleSearchSelector() {
  if (!isGooglePage()) return null;
  const field = document.querySelector('textarea[name="q"], #APjFqb');
  return field ? 'textarea[name="q"]' : null;
}

function collectInteractables() {
  const selector =
    'textarea, input:not([type="hidden"]), a[href], button, [role="button"], [role="link"], [role="tab"], [role="searchbox"], input[type="submit"], input[type="button"], summary';
  const seen = new Set();
  /** @type {{ role: string; text: string; selector: string }[]} */
  const out = [];

  const googleSearch = getGoogleSearchSelector();
  if (googleSearch) {
    out.push({
      role: 'searchbox',
      text: 'Google search box (type query here)',
      selector: googleSearch,
    });
    seen.add(googleSearch);
  }

  for (const el of document.querySelectorAll(selector)) {
    if (!(el instanceof HTMLElement)) continue;
    if (!isVisibleElement(el)) continue;

    const selectorHint = suggestSelector(el);
    if (!selectorHint || seen.has(selectorHint)) continue;
    seen.add(selectorHint);

    const text =
      (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80) ||
      '(no label)';

    out.push({
      role: inferRole(el),
      text,
      selector: selectorHint,
    });
    if (out.length >= 60) break;
  }

  return out;
}

/**
 * @param {Element} el
 */
function isVisibleElement(el) {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * @param {Element} el
 */
function inferRole(el) {
  const tag = el.tagName.toLowerCase();
  const explicit = el.getAttribute('role');
  if (explicit) return explicit;
  if (tag === 'a') return 'link';
  if (tag === 'button' || tag === 'summary') return 'button';
  if (tag === 'input') return 'input';
  return tag;
}

/**
 * @param {Element} el
 * @returns {string}
 */
function suggestSelector(el) {
  if (!(el instanceof HTMLElement)) return '';
  const tag = el.tagName.toLowerCase();

  if (el.id && !/\s/.test(el.id)) {
    return `#${CSS.escape(el.id)}`;
  }

  const testId = el.getAttribute('data-testid');
  if (testId) return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;

  const name = el.getAttribute('name');
  if (name) return `${tag}[name="${name.replace(/"/g, '\\"')}"]`;

  if (tag === 'a' && el instanceof HTMLAnchorElement && el.href) {
    try {
      const u = new URL(el.href);
      if (u.hash && u.hash.length > 1) {
        return `a[href="${u.hash.replace(/"/g, '\\"')}"]`;
      }
      const last = u.pathname.split('/').filter(Boolean).pop();
      if (last) return `a[href*="${last.replace(/"/g, '\\"')}"]`;
    } catch {
      /* ignore */
    }
  }

  const cls = [...el.classList].find((c) => c && !/^ng-|^css-/.test(c));
  if (cls) return `${tag}.${cls}`;

  return tag;
}

/**
 * @param {{ type: string; selector?: string; text?: string; key?: string; url?: string }} action
 */
function normalizePageAction(action) {
  const out = { ...action };
  if (!isGooglePage()) return out;

  const sel = String(out.selector || '');
  if (/^\[name=["']q["']\]$/i.test(sel.trim()) || /input\[name=["']q["']\]/i.test(sel)) {
    out.selector = 'textarea[name="q"]';
  }
  if (/search\s*query/i.test(sel) && out.type === 'modify-dom') {
    out.selector = 'textarea[name="q"]';
  }
  if (out.type === 'click' && /btnK|btnG|Google Search/i.test(sel)) {
    out.type = 'press';
    out.selector = 'textarea[name="q"]';
    out.key = 'Enter';
  }
  return out;
}

async function executeActions(actions) {
  for (const raw of actions) {
    const action = normalizePageAction(raw);
    console.log('Executing AI action:', action);
    switch (action.type) {
      case 'inject-css': {
        const style = document.createElement('style');
        style.innerHTML = action.value;
        document.head.appendChild(style);
        break;
      }

      case 'modify-dom': {
        const target = resolveEditable(action.selector);
        if (target) {
          highlightElement(target);
          if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
            target.value = action.text ?? '';
            target.dispatchEvent(new Event('input', { bubbles: true }));
          } else {
            target.innerText = action.text ?? '';
          }
        }
        break;
      }

      case 'press': {
        const field = resolveEditable(action.selector);
        if (field) {
          highlightElement(field, '#ffc107');
          dispatchEnterKey(field, action.key || 'Enter');
        }
        break;
      }

      case 'scroll':
        await runScrollAction(action);
        break;

      case 'click': {
        const btn = resolveClickable(action.selector);
        if (btn) {
          btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
          await delay(350);
          highlightElement(btn, '#ffc107');
          btn.click();
        }
        break;
      }

      case 'navigate':
        window.location.href = action.url;
        break;

      default:
        console.warn('AI Action: Unknown action type:', action.type);
    }
    await delay(500);
  }
}

/**
 * @param {{ selector?: string; y?: number; to?: string; behavior?: string; block?: string }} action
 */
async function runScrollAction(action) {
  const behavior = action.behavior === 'instant' ? 'instant' : 'smooth';

  if (action.selector) {
    const el = document.querySelector(action.selector);
    if (el instanceof HTMLElement) {
      highlightElement(el, '#17a2b8');
      el.scrollIntoView({
        behavior,
        block: action.block || 'center',
        inline: 'nearest',
      });
      return;
    }
  }

  if (action.to === 'bottom') {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    return;
  }
  if (action.to === 'top') {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  if (typeof action.y === 'number' && Number.isFinite(action.y)) {
    window.scrollBy({ top: action.y, behavior });
  }
}

/**
 * @param {string | undefined} selector
 */
function resolveEditable(selector) {
  if (!selector) return null;
  const candidates = [selector];
  if (/^\[name=["']q["']\]$/i.test(selector.trim())) {
    candidates.push('textarea[name="q"]', '#APjFqb');
  }
  for (const sel of candidates) {
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.tagName === 'LABEL') {
        const linked = resolveLabelTarget(node);
        if (linked) return linked;
        continue;
      }
      if (node instanceof HTMLInputElement && node.type === 'hidden') continue;
      if (!isVisibleElement(node)) continue;
      return node;
    }
  }

  if (isGooglePage() && /q|search/i.test(String(selector))) {
    return document.querySelector('textarea[name="q"]');
  }

  return null;
}

/**
 * @param {HTMLLabelElement} label
 */
function resolveLabelTarget(label) {
  const id = label.htmlFor;
  if (!id) return null;
  const el = document.getElementById(id);
  return el instanceof HTMLElement ? el : null;
}

/**
 * @param {HTMLElement} el
 * @param {string} key
 */
function dispatchEnterKey(el, key) {
  el.focus();
  if (key !== 'Enter') {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    return;
  }
  for (const type of ['keydown', 'keypress', 'keyup']) {
    el.dispatchEvent(
      new KeyboardEvent(type, {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      })
    );
  }
  if (el.form) {
    try {
      el.form.requestSubmit();
    } catch {
      el.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  }
}

/**
 * @param {string | undefined} selector
 */
function resolveClickable(selector) {
  if (!selector) return null;
  const direct = resolveEditable(selector);
  if (direct) return direct;

  const candidates = [selector];
  if (/^\[name=["']q["']\]$/i.test(String(selector).trim())) {
    candidates.push('textarea[name="q"]', '#APjFqb');
  }

  for (const sel of candidates) {
    const nodes = document.querySelectorAll(sel);
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      if (!isVisibleElement(node)) continue;
      return node;
    }
  }
  return null;
}

/**
 * @param {number} ms
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function highlightElement(el, color = '#007bff') {
  const originalBorder = el.style.border;
  const originalTransition = el.style.transition;

  el.style.transition = 'border 0.3s ease';
  el.style.border = `4px solid ${color}`;

  setTimeout(() => {
    el.style.border = '4px solid #28a745';
  }, 300);

  setTimeout(() => {
    el.style.border = originalBorder;
    el.style.transition = originalTransition;
  }, 3000);
}

/** Injected API — used by tabBridge via scripting.executeScript (bfcache-safe). */
globalThis.__OPENCOMET_API__ = {
  capturePageForAssist,
  executeActions,
};
