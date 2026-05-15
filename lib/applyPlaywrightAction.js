/**
 * @param {import('playwright').Page} page
 * @param {{ type: string; selector?: string; text?: string; value?: string; url?: string }} action
 */
async function applyPlaywrightAction(page, action) {
  switch (action.type) {
    case 'inject-css': {
      const css = action.value ?? '';
      await page.addStyleTag({ content: css });
      break;
    }
    case 'modify-dom': {
      const selector = action.selector;
      if (!selector) break;
      const loc = page.locator(selector).first();
      if ((await loc.count()) === 0) break;
      const isField = await loc.evaluate(
        (el) => el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
      );
      if (isField) await loc.fill(action.text ?? '');
      else await loc.evaluate((el, t) => { el.textContent = t; }, action.text ?? '');
      break;
    }
    case 'click': {
      if (action.selector) await page.locator(action.selector).first().click();
      break;
    }
    case 'navigate': {
      if (action.url) await page.goto(action.url, { waitUntil: 'networkidle' });
      break;
    }
    default:
      console.warn('Unknown action type:', action.type);
  }
}

module.exports = { applyPlaywrightAction };
