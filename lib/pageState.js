function domMaxChars() {
  const n = Number(process.env.DOM_RESPONSE_MAX_CHARS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2_000_000) : 100_000;
}

/**
 * @param {string} html
 */
function capDom(html) {
  const full = html || '';
  const max = domMaxChars();
  if (full.length <= max) {
    return { beforeDom: full, domTruncated: false, domLength: full.length };
  }
  return {
    beforeDom: `${full.slice(0, max)}\n<!-- response truncated; full page was ${full.length} chars -->`,
    domTruncated: true,
    domLength: full.length,
  };
}

/**
 * @param {import('playwright').Page} page
 */
async function syncPageState(page) {
  try {
    await page.waitForLoadState('domcontentloaded', { timeout: 8000 });
  } catch (_) {
    /* page may already be closed or timing out on heavy SPAs */
  }
  try {
    await page.waitForLoadState('networkidle', { timeout: 4000 });
  } catch (_) {
    /* networkidle often never fires on Google; domcontentloaded is enough */
  }
  return {
    url: page.url(),
    beforeDom: await page.content(),
  };
}

module.exports = { capDom, syncPageState, domMaxChars };
