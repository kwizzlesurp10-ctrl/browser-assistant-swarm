const { test } = require('node:test');
const assert = require('node:assert/strict');

test('buildSelectorCandidates prefers id and name', async () => {
  const { buildSelectorCandidates, pickBestSelector, selectorForId } = await import(
    '../lib/domSelector.mjs'
  );

  assert.equal(selectorForId('search'), '#search');
  assert.equal(selectorForId('weird:id'), '[id="weird:id"]');

  const candidates = buildSelectorCandidates({
    tagName: 'TEXTAREA',
    id: 'APjFqb',
    name: 'q',
  });
  assert.ok(candidates.includes('#APjFqb'));
  assert.ok(candidates.some((c) => c.includes('[name="q"]')));

  const best = pickBestSelector(candidates, {
    '#APjFqb': 1,
    'textarea[name="q"]': 1,
    textarea: 3,
  });
  assert.equal(best, '#APjFqb');
});

test('pickBestSelector falls back to first match', async () => {
  const { buildSelectorCandidates, pickBestSelector } = await import('../lib/domSelector.mjs');
  const candidates = buildSelectorCandidates({ tagName: 'button', className: 'btn primary' });
  const best = pickBestSelector(candidates, { button: 2, 'button.btn': 1 });
  assert.equal(best, 'button.btn');
});
