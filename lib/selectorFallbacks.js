/**
 * Playwright selector attempts when models use common but wrong selectors.
 * @param {string} selector
 * @returns {string[]}
 */
function expandSelectorAttempts(selector) {
  const trimmed = selector.trim();

  if (/^\[name=["']q["']\]$/i.test(trimmed)) {
    return ['textarea[name="q"]', '#APjFqb', 'textarea#APjFqb'];
  }

  const attempts = [trimmed];

  if (/input\[name=["']q["']\]/i.test(trimmed)) {
    attempts.push('textarea[name="q"]', '#APjFqb', 'textarea#APjFqb');
  }

  if (/textarea\[name=["']q["']\]/i.test(trimmed)) {
    attempts.push('#APjFqb', 'textarea#APjFqb');
  }

  if (/^#APjFqb$/i.test(trimmed)) {
    attempts.push('textarea[name="q"]');
  }

  if (/btnK|btnG|google search/i.test(trimmed) || /input\[name=["']btnK["']\]/i.test(trimmed)) {
    attempts.push(
      'input[name="btnK"]',
      'input[name="btnG"]',
      'input[type="submit"][name="btnK"]',
      'input[value="Google Search"]',
      '[aria-label="Google Search"]'
    );
  }

  return [...new Set(attempts)];
}

/**
 * @param {import('playwright').Locator} loc
 */
async function isFillableLocator(loc) {
  const visible = await loc.isVisible().catch(() => false);
  if (!visible) return false;
  const editable = await loc.isEditable().catch(() => false);
  if (editable) return true;
  return loc
    .evaluate((el) => {
      if (el.tagName === 'TEXTAREA') return !el.disabled && !el.readOnly;
      if (el.tagName === 'INPUT') {
        const type = (el.type || '').toLowerCase();
        if (type === 'hidden') return false;
        return !el.disabled && !el.readOnly;
      }
      return true;
    })
    .catch(() => false);
}

/**
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {{ requireEditable?: boolean }} [options]
 */
async function resolveFirstLocator(page, selector, options = {}) {
  const { requireEditable = false } = options;

  for (const sel of expandSelectorAttempts(selector)) {
    const root = page.locator(sel);
    const count = await root.count();
    if (count === 0) continue;

    for (let i = 0; i < count; i++) {
      const loc = root.nth(i);
      if (requireEditable) {
        if (!(await isFillableLocator(loc))) continue;
      } else {
        const visible = await loc.isVisible().catch(() => false);
        if (!visible) continue;
      }
      return { loc, selector: sel };
    }
  }
  return null;
}

module.exports = {
  expandSelectorAttempts,
  resolveFirstLocator,
  isFillableLocator,
};
