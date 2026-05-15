const { resolveFirstLocator } = require('./selectorFallbacks');

const SEARCH_SUBMIT_RE =
  /btnK|btnG|google\s*search|search\s*button|input\[type=["']submit["']\]|button\[type=["']submit["']\]/i;

/**
 * @param {string | undefined} selector
 */
function isGoogleSearchSubmitSelector(selector) {
  if (!selector) return false;
  return SEARCH_SUBMIT_RE.test(selector);
}

/**
 * Best-effort cookie / consent dismissal (Google and common patterns).
 * @param {import('playwright').Page} page
 */
async function dismissBlockingOverlays(page) {
  const attempts = [
    'button:has-text("Accept all")',
    'button:has-text("Accept All")',
    '#L2AGLb',
    'button:has-text("I agree")',
    '[aria-label*="Accept"][role="button"]',
  ];
  for (const sel of attempts) {
    const loc = page.locator(sel).first();
    try {
      if ((await loc.count()) === 0) continue;
      if (!(await loc.isVisible({ timeout: 400 }))) continue;
      await loc.click({ timeout: 2000 });
      await page.waitForTimeout(300);
      return;
    } catch {
      /* try next */
    }
  }
}

/**
 * Submit Google search via Enter on the query field (btnK is often hidden).
 * @param {import('playwright').Page} page
 * @param {number} timeout
 */
async function submitSearchViaEnter(page, timeout) {
  const resolved = await resolveFirstLocator(page, 'textarea[name="q"]');
  if (!resolved) return null;
  await resolved.loc.press('Enter', { timeout });
  return {
    ok: true,
    method: 'enter',
    selectorResolved: resolved.selector,
  };
}

module.exports = {
  isGoogleSearchSubmitSelector,
  dismissBlockingOverlays,
  submitSearchViaEnter,
  SEARCH_SUBMIT_RE,
};
