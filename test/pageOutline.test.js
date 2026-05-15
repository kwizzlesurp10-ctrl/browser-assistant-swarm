const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  capAssistHtml,
  formatPageOutline,
  assistDomMaxChars,
} = require('../lib/pageOutline');

test('capAssistHtml truncates large HTML', () => {
  const big = 'x'.repeat(assistDomMaxChars() + 500);
  const out = capAssistHtml(big, 1000);
  assert.equal(out.domTruncated, true);
  assert.ok(out.html.length < big.length);
});

test('formatPageOutline includes title and text sample', () => {
  const text = formatPageOutline({
    title: 'Example',
    url: 'https://example.com',
    textSample: 'Hello world',
  });
  assert.match(text, /Example/);
  assert.match(text, /Hello world/);
});
