/**
 * Build a short CSS selector hint for an interactive element (pure helpers for tests + docs).
 * @param {{ id?: string; tag?: string; name?: string; dataTestId?: string; href?: string; className?: string }} parts
 * @returns {string}
 */
function buildSelectorHint(parts) {
  const tag = (parts.tag || 'a').toLowerCase();
  if (parts.id && !/\s/.test(parts.id)) return `#${parts.id}`;
  if (parts.dataTestId) return `[data-testid="${parts.dataTestId}"]`;
  if (parts.name) return `${tag}[name="${parts.name}"]`;
  if (parts.href) {
    try {
      const u = new URL(parts.href);
      if (u.hash && u.hash.length > 1) return `a[href="${u.hash}"]`;
      const path = u.pathname.split('/').filter(Boolean).pop();
      if (path) return `a[href*="${path}"]`;
    } catch {
      /* ignore */
    }
  }
  const cls = String(parts.className || '')
    .trim()
    .split(/\s+/)
    .filter((c) => c && !/^ng-/.test(c))[0];
  if (cls) return `${tag}.${cls}`;
  return tag;
}

module.exports = { buildSelectorHint };
