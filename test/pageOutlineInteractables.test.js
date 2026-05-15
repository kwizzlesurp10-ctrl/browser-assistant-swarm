const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatPageOutline } = require('../lib/pageOutline');

test('formatPageOutline lists interactables for click/scroll', () => {
  const text = formatPageOutline({
    title: 'Demo',
    url: 'https://example.com',
    interactables: [
      { role: 'link', text: 'Pricing', selector: 'a[href*="pricing"]' },
    ],
  });
  assert.match(text, /Clickable targets/);
  assert.match(text, /Pricing/);
  assert.match(text, /a\[href\*="pricing"\]/);
});
