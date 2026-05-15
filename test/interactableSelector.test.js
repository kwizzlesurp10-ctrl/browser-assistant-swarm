const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSelectorHint } = require('../lib/interactableSelector');

test('buildSelectorHint prefers id', () => {
  assert.equal(buildSelectorHint({ id: 'pricing', tag: 'section' }), '#pricing');
});

test('buildSelectorHint uses data-testid', () => {
  assert.equal(
    buildSelectorHint({ dataTestId: 'submit-btn', tag: 'button' }),
    '[data-testid="submit-btn"]'
  );
});
