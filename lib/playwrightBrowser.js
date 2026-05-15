const { chromium, firefox } = require('playwright');

/**
 * @returns {'chromium' | 'firefox'}
 */
function playwrightBrowserName() {
  const name = (process.env.PLAYWRIGHT_BROWSER || 'chromium').trim().toLowerCase();
  return name === 'firefox' ? 'firefox' : 'chromium';
}

/**
 * @param {{ headless?: boolean }} [options]
 */
async function launchPlaywrightBrowser(options = {}) {
  const headless = options.headless ?? process.env.HEADLESS !== '0';
  const engine = playwrightBrowserName();
  if (engine === 'firefox') return firefox.launch({ headless });
  return chromium.launch({ headless });
}

module.exports = { playwrightBrowserName, launchPlaywrightBrowser };
