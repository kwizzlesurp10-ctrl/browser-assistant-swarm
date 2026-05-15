const SENSITIVE_SELECTOR_RE =
  /pay|purchase|checkout|billing|card|password|delete|confirm|unsubscribe|logout|sign[\s-]?out/i;

const SENSITIVE_URL_RE = /pay|checkout|billing|account\/delete|password/i;

/**
 * @param {{ type: string; selector?: string; url?: string; text?: string; value?: string }} action
 */
function actionRequiresApproval(action) {
  if (!action || typeof action.type !== 'string') return false;
  const blob = [
    action.type,
    action.selector || '',
    action.url || '',
    action.text || '',
    action.value || '',
  ]
    .join(' ')
    .toLowerCase();

  if (action.type === 'navigate' && action.url && SENSITIVE_URL_RE.test(action.url)) {
    return true;
  }
  if (['click', 'modify-dom', 'press'].includes(action.type)) {
    if (action.selector && SENSITIVE_SELECTOR_RE.test(action.selector)) return true;
    if (action.text && SENSITIVE_SELECTOR_RE.test(action.text)) return true;
  }
  return false;
}

/**
 * @param {object[]} actions
 * @param {{ autoApprove?: boolean }} [options]
 */
function partitionActions(actions, options = {}) {
  const autoApprove =
    options.autoApprove ?? process.env.AUTO_APPROVE_SENSITIVE === '1';
  if (autoApprove) return { approved: actions, blocked: [] };

  /** @type {object[]} */
  const approved = [];
  /** @type {object[]} */
  const blocked = [];
  for (const action of actions) {
    if (actionRequiresApproval(action)) blocked.push(action);
    else approved.push(action);
  }
  return { approved, blocked };
}

module.exports = { actionRequiresApproval, partitionActions, SENSITIVE_SELECTOR_RE };
