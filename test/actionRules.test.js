const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAction } = require('../lib/actionRules');

test('normalizeAction maps .h1 to h1', () => {
  const out = normalizeAction({ type: 'click', selector: '.h1' });
  assert.equal(out.selector, 'h1');
});

test('normalizeAction leaves valid selectors unchanged', () => {
  const out = normalizeAction({ type: 'click', selector: 'a[href]' });
  assert.equal(out.selector, 'a[href]');
});

test('normalizeAction maps bare [name=q] to textarea', () => {
  const out = normalizeAction({ type: 'modify-dom', selector: '[name="q"]', text: 'x' });
  assert.equal(out.selector, 'textarea[name="q"]');
});
