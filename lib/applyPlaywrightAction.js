const { normalizeAction, actionTimeoutMs } = require('./actionRules');
const { resolveFirstLocator } = require('./selectorFallbacks');
const {
  isGoogleSearchSubmitSelector,
  dismissBlockingOverlays,
  submitSearchViaEnter,
} = require('./googleSearch');

/**
 * @param {import('playwright').Page} page
 * @param {{ type: string; selector?: string; text?: string; value?: string; url?: string }} action
 * @returns {Promise<{ ok: boolean; skipped?: boolean; reason?: string; error?: string }>}
 */
async function applyPlaywrightAction(page, action) {
  const normalized = normalizeAction(action);
  const timeout = actionTimeoutMs();

  switch (normalized.type) {
    case 'inject-css': {
      const css = normalized.value ?? '';
      if (!css.trim()) {
        return { ok: false, skipped: true, reason: 'inject-css: empty value' };
      }
      await page.addStyleTag({ content: css });
      return { ok: true };
    }
    case 'modify-dom': {
      const selector = normalized.selector;
      if (!selector) {
        return { ok: false, skipped: true, reason: 'modify-dom: missing selector' };
      }
      const resolved = await resolveFirstLocator(page, selector, { requireEditable: true });
      if (!resolved) {
        return { ok: false, skipped: true, reason: `modify-dom: no match for ${selector}` };
      }
      const { loc, selector: matched } = resolved;
      const isField = await loc.evaluate(
        (el) => el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
      );
      if (isField) {
        await loc.fill(normalized.text ?? '', { timeout });
      }
      else {
        await loc.evaluate((el, t) => {
          el.textContent = t;
        }, normalized.text ?? '', { timeout });
      }
      const out = { ok: true };
      if (matched !== selector) out.selectorResolved = matched;
      return out;
    }
    case 'press': {
      const selector = normalized.selector;
      const key = normalized.key || 'Enter';
      if (!selector) {
        return { ok: false, skipped: true, reason: 'press: missing selector' };
      }
      const resolved = await resolveFirstLocator(page, selector, { requireEditable: true });
      if (!resolved) {
        return { ok: false, skipped: true, reason: `press: no match for ${selector}` };
      }
      try {
        await resolved.loc.press(key, { timeout });
        const out = { ok: true, method: 'press', key };
        if (resolved.selector !== selector) out.selectorResolved = resolved.selector;
        return out;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message.split('\n')[0] };
      }
    }
    case 'click': {
      const selector = normalized.selector;
      if (!selector) {
        return { ok: false, skipped: true, reason: 'click: missing selector' };
      }

      await dismissBlockingOverlays(page);

      if (isGoogleSearchSubmitSelector(selector)) {
        const viaEnter = await submitSearchViaEnter(page, timeout);
        if (viaEnter) return viaEnter;
      }

      const resolved = await resolveFirstLocator(page, selector);
      if (!resolved) {
        return {
          ok: false,
          skipped: true,
          reason: `click: no match for ${selector} (use h1 not .h1 for headings)`,
        };
      }
      const loc = resolved.loc;
      const out = { ok: true };
      if (resolved.selector !== selector) out.selectorResolved = resolved.selector;

      try {
        await loc.scrollIntoViewIfNeeded({ timeout: Math.min(timeout, 3000) });
      } catch {
        /* non-fatal */
      }

      try {
        await loc.click({ timeout });
        return out;
      } catch (firstErr) {
        try {
          await loc.click({ timeout: Math.min(timeout, 3000), force: true });
          out.method = 'force-click';
          return out;
        } catch {
          if (isGoogleSearchSubmitSelector(selector)) {
            const viaEnter = await submitSearchViaEnter(page, timeout);
            if (viaEnter) return viaEnter;
          }
          const message = firstErr instanceof Error ? firstErr.message : String(firstErr);
          return { ok: false, error: message.split('\n')[0] };
        }
      }
    }
    case 'scroll': {
      const behavior = normalized.behavior === 'instant' ? 'auto' : 'smooth';
      if (normalized.selector) {
        const resolved = await resolveFirstLocator(page, normalized.selector);
        if (!resolved) {
          return {
            ok: false,
            skipped: true,
            reason: `scroll: no match for ${normalized.selector}`,
          };
        }
        await resolved.loc.scrollIntoViewIfNeeded({ timeout });
        return { ok: true, method: 'scroll-into-view' };
      }
      if (normalized.to === 'bottom' || normalized.to === 'top') {
        await page.evaluate(
          (to, smooth) => {
            window.scrollTo({
              top: to === 'bottom' ? document.documentElement.scrollHeight : 0,
              behavior: smooth ? 'smooth' : 'auto',
            });
          },
          normalized.to,
          behavior === 'smooth'
        );
        return { ok: true, method: `scroll-${normalized.to}` };
      }
      const y = Number(normalized.y);
      if (Number.isFinite(y)) {
        await page.evaluate(
          (delta, smooth) => {
            window.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' });
          },
          y,
          behavior === 'smooth'
        );
        return { ok: true, method: 'scroll-by' };
      }
      return { ok: false, skipped: true, reason: 'scroll: need selector, y, or to' };
    }
    case 'navigate': {
      if (!normalized.url) {
        return { ok: false, skipped: true, reason: 'navigate: missing url' };
      }
      try {
        await page.goto(normalized.url, {
          waitUntil: 'domcontentloaded',
          timeout: Math.max(timeout * 3, 15000),
        });
        try {
          await page.waitForLoadState('networkidle', { timeout: timeout });
        } catch (_) {
          /* heavy sites (e.g. Google) may never reach networkidle */
        }
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message.split('\n')[0] };
      }
    }
    default:
      console.warn('Unknown action type:', normalized.type);
      return { ok: false, skipped: true, reason: `unknown type: ${normalized.type}` };
  }
}

module.exports = { applyPlaywrightAction, normalizeAction };
