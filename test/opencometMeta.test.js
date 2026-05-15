const { test } = require('node:test');
const assert = require('node:assert/strict');
const { OPENCOMET_PRODUCT, OPENCOMET_STACK } = require('../lib/opencometMeta');

test('product identifies OpenComet merge', () => {
  assert.equal(OPENCOMET_PRODUCT.name, 'OpenComet Browser Assistant');
  assert.equal(OPENCOMET_PRODUCT.legacyName, 'browser-assistant-swarm');
});

test('stack documents browser and agent layers', () => {
  assert.ok(OPENCOMET_STACK.browser.automation.includes('Playwright'));
  assert.ok(OPENCOMET_STACK.agent.orchestration.includes('LangGraph'));
  assert.ok(OPENCOMET_STACK.surfaces.api.includes('POST /analyze'));
});
