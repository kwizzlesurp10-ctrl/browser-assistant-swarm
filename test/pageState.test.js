const test = require('node:test');
const assert = require('node:assert');
const { capDom, syncPageState, domMaxChars } = require('../lib/pageState');

test('capDom leaves small HTML unchanged', () => {
  const html = '<html><body>hi</body></html>';
  const out = capDom(html);
  assert.strictEqual(out.beforeDom, html);
  assert.strictEqual(out.domTruncated, false);
  assert.strictEqual(out.domLength, html.length);
});

test('capDom truncates when over limit', () => {
  const prev = process.env.DOM_RESPONSE_MAX_CHARS;
  process.env.DOM_RESPONSE_MAX_CHARS = '50';
  try {
    const html = 'x'.repeat(200);
    const out = capDom(html);
    assert.strictEqual(out.domTruncated, true);
    assert.strictEqual(out.domLength, 200);
    assert.ok(out.beforeDom.length < 200);
    assert.match(out.beforeDom, /truncated/);
  } finally {
    if (prev === undefined) delete process.env.DOM_RESPONSE_MAX_CHARS;
    else process.env.DOM_RESPONSE_MAX_CHARS = prev;
  }
});

test('syncPageState returns url and content from page', async () => {
  const page = {
    url: () => 'https://www.google.com/search?q=golden+duck',
    content: async () => '<html><title>golden duck</title></html>',
    waitForLoadState: async () => {},
  };
  const state = await syncPageState(page);
  assert.strictEqual(state.url, page.url());
  assert.match(state.beforeDom, /golden duck/);
});

test('domMaxChars defaults to 100000', () => {
  const prev = process.env.DOM_RESPONSE_MAX_CHARS;
  delete process.env.DOM_RESPONSE_MAX_CHARS;
  try {
    assert.strictEqual(domMaxChars(), 100_000);
  } finally {
    if (prev !== undefined) process.env.DOM_RESPONSE_MAX_CHARS = prev;
  }
});
