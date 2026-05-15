const { isGoogleSearchSubmitSelector } = require('./googleSearch');

/**
 * @param {string | undefined} url
 */
function isGoogleSearchUrl(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host === 'google.com' || host.endsWith('.google.com');
  } catch {
    return false;
  }
}

/**
 * @param {string} task
 */
function taskRequestsGoogleSearch(task) {
  const t = String(task || '').toLowerCase();
  return /\b(search for|search google|google search|look up|query for|type .+ into (the )?search|find .+ on google)\b/.test(
    t
  );
}

const GOOGLE_ASSIST_HINT = `
Google.com rules (critical):
- Search input is ONLY textarea[name="q"] or #APjFqb — never [name="q"], input[name="q"], labels, or "Search query" text nodes.
- Do NOT modify the search box unless the user explicitly asked to search for something.
- To search: {"type":"modify-dom","selector":"textarea[name=\\"q\\"]","text":"QUERY"} then {"type":"press","selector":"textarea[name=\\"q\\"]","key":"Enter"}.
- Never click btnK/btnG or "Google Search" buttons (hidden). Never click elements labeled only "Search query".
`;

/**
 * @param {{ type: string; selector?: string; text?: string; key?: string; url?: string }} action
 * @param {string | undefined} pageUrl
 * @param {string} [task]
 */
function normalizeGoogleAssistAction(action, pageUrl, task) {
  if (!action || !isGoogleSearchUrl(pageUrl)) return action;

  const out = { ...action };
  const sel = String(out.selector || '');

  if (/^\[name=["']q["']\]$/i.test(sel.trim()) || /input\[name=["']q["']\]/i.test(sel)) {
    out.selector = 'textarea[name="q"]';
  }

  if (/search\s*query|aria-label/i.test(sel) && out.type === 'modify-dom') {
    out.selector = 'textarea[name="q"]';
  }

  if (out.type === 'click' && isGoogleSearchSubmitSelector(sel)) {
    out.type = 'press';
    out.selector = 'textarea[name="q"]';
    out.key = 'Enter';
  }

  const touchesSearch =
    out.type === 'modify-dom' || out.type === 'press' || out.type === 'click';
  const targetsSearch =
    /\[name=["']q["']\]|textarea|APjFqb|search/i.test(sel) ||
    (out.type === 'modify-dom' && out.text);

  if (touchesSearch && targetsSearch && !taskRequestsGoogleSearch(task)) {
    return { ...out, type: 'noop', _skipped: 'google-search-not-requested' };
  }

  return out;
}

/**
 * @param {object[]} actions
 * @param {string | undefined} pageUrl
 * @param {string} [task]
 */
function normalizeAssistActions(actions, pageUrl, task) {
  if (!Array.isArray(actions)) return [];
  return actions
    .map((a) => normalizeGoogleAssistAction(a, pageUrl, task))
    .filter((a) => a.type !== 'noop');
}

module.exports = {
  isGoogleSearchUrl,
  taskRequestsGoogleSearch,
  GOOGLE_ASSIST_HINT,
  normalizeGoogleAssistAction,
  normalizeAssistActions,
};
