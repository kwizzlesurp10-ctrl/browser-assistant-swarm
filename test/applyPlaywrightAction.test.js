const { test } = require('node:test');
const assert = require('node:assert/strict');
const { applyPlaywrightAction } = require('../lib/applyPlaywrightAction');

test('inject-css calls addStyleTag with content', async () => {
  const calls = [];
  const page = {
    addStyleTag: async (opts) => {
      calls.push(opts);
    },
  };
  await applyPlaywrightAction(page, { type: 'inject-css', value: 'body{margin:0}' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].content, 'body{margin:0}');
});

test('click uses locator click', async () => {
  const clicks = [];
  const page = {
    locator: (sel) => ({
      first: () => ({
        click: async () => {
          clicks.push(sel);
        },
      }),
    }),
  };
  await applyPlaywrightAction(page, { type: 'click', selector: '#go' });
  assert.deepEqual(clicks, ['#go']);
});

test('modify-dom fills input fields', async () => {
  let fillArg = null;
  const page = {
    locator: (sel) => {
      assert.equal(sel, '#q');
      return {
        first: () => ({
          count: async () => 1,
          evaluate: async (fn) => fn({ tagName: 'INPUT' }),
          fill: async (text) => {
            fillArg = text;
          },
        }),
      };
    },
  };
  await applyPlaywrightAction(page, { type: 'modify-dom', selector: '#q', text: 'hello' });
  assert.equal(fillArg, 'hello');
});

test('navigate calls page.goto', async () => {
  const gotos = [];
  const page = {
    goto: async (url, opts) => {
      gotos.push({ url, opts });
    },
  };
  await applyPlaywrightAction(page, { type: 'navigate', url: 'https://a.test/' });
  assert.equal(gotos.length, 1);
  assert.equal(gotos[0].url, 'https://a.test/');
});

test('modify-dom sets textContent on non-input', async () => {
  let textArg;
  const page = {
    locator: () => ({
      first: () => ({
        count: async () => 1,
        evaluate: async (fn, arg) => {
          if (arg === undefined) return fn({ tagName: 'DIV' });
          textArg = arg;
          return undefined;
        },
      }),
    }),
  };
  await applyPlaywrightAction(page, { type: 'modify-dom', selector: 'p', text: 'hi' });
  assert.equal(textArg, 'hi');
});

test('unknown action type is a no-op', async () => {
  await applyPlaywrightAction({}, { type: 'nope' });
});
