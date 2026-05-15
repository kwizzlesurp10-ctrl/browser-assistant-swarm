const { test } = require('node:test');
const assert = require('node:assert/strict');
const { playwrightBrowserName } = require('../lib/playwrightBrowser');

test('playwrightBrowserName defaults to chromium', () => {
  const prev = process.env.PLAYWRIGHT_BROWSER;
  delete process.env.PLAYWRIGHT_BROWSER;
  assert.equal(playwrightBrowserName(), 'chromium');
  if (prev === undefined) delete process.env.PLAYWRIGHT_BROWSER;
  else process.env.PLAYWRIGHT_BROWSER = prev;
});

test('playwrightBrowserName respects firefox env', () => {
  const prev = process.env.PLAYWRIGHT_BROWSER;
  process.env.PLAYWRIGHT_BROWSER = 'firefox';
  assert.equal(playwrightBrowserName(), 'firefox');
  if (prev === undefined) delete process.env.PLAYWRIGHT_BROWSER;
  else process.env.PLAYWRIGHT_BROWSER = prev;
});
