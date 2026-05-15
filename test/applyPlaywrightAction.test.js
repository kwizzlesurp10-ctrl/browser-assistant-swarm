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

function locatorStub(match, handlers = {}) {
  const node = {
    count: async () => (match ? 1 : 0),
    isVisible: handlers.isVisible ?? (async () => true),
    isEditable: handlers.isEditable ?? (async () => true),
    evaluate: handlers.evaluate ?? (async (fn) => fn({ tagName: 'INPUT' })),
    click: handlers.click ?? (async () => {}),
    fill: handlers.fill ?? (async () => {}),
    press: handlers.press ?? (async () => {}),
    scrollIntoViewIfNeeded: async () => {},
  };
  return {
    count: async () => (match ? 1 : 0),
    nth: () => node,
    first: () => node,
  };
}

test('click uses locator click', async () => {
  const clicks = [];
  const page = {
    locator: (sel) =>
      locatorStub(sel === '#go', {
        click: async () => {
          clicks.push(sel);
        },
      }),
    waitForTimeout: async () => {},
  };
  const result = await applyPlaywrightAction(page, { type: 'click', selector: '#go' });
  assert.equal(result.ok, true);
  assert.deepEqual(clicks, ['#go']);
});

test('click skips missing selector without throwing', async () => {
  let clicked = false;
  const page = {
    locator: () => locatorStub(false, { click: async () => { clicked = true; } }),
    waitForTimeout: async () => {},
  };
  const result = await applyPlaywrightAction(page, { type: 'click', selector: '.h1' });
  assert.equal(result.ok, false);
  assert.equal(result.skipped, true);
  assert.equal(clicked, false);
  assert.match(result.reason, /h1/);
});

test('click fixes .h1 to h1 before lookup', async () => {
  const selectors = [];
  const page = {
    locator: (sel) => {
      selectors.push(sel);
      return locatorStub(sel === 'h1');
    },
    waitForTimeout: async () => {},
  };
  const result = await applyPlaywrightAction(page, { type: 'click', selector: '.h1' });
  assert.equal(result.ok, true);
  assert.ok(selectors.includes('h1'));
});

test('modify-dom normalizes [name=q] to textarea and fills', async () => {
  let filled = false;
  const page = {
    locator: (sel) =>
      locatorStub(sel === 'textarea[name="q"]', {
        evaluate: async (fn) => fn({ tagName: 'TEXTAREA' }),
        fill: async () => {
          filled = true;
        },
      }),
  };
  const result = await applyPlaywrightAction(page, {
    type: 'modify-dom',
    selector: '[name="q"]',
    text: 'golden duck',
  });
  assert.equal(result.ok, true);
  assert.equal(filled, true);
});

test('modify-dom falls back from input[name=q] to textarea', async () => {
  const tried = [];
  let filled = false;
  const page = {
    locator: (sel) => {
      tried.push(sel);
      const isTextarea = sel === 'textarea[name="q"]';
      return locatorStub(isTextarea, {
        evaluate: async (fn) => fn({ tagName: 'TEXTAREA' }),
        fill: async () => {
          filled = true;
        },
      });
    },
  };
  const result = await applyPlaywrightAction(page, {
    type: 'modify-dom',
    selector: "input[name='q']",
    text: 'golden duck',
  });
  assert.equal(result.ok, true);
  assert.equal(filled, true);
  assert.equal(result.selectorResolved, 'textarea[name="q"]');
  assert.ok(tried.includes("input[name='q']"));
});

test('modify-dom fills input fields', async () => {
  let fillArg = null;
  const page = {
    locator: (sel) => {
      assert.equal(sel, '#q');
      return locatorStub(true, {
        evaluate: async (fn) => fn({ tagName: 'INPUT' }),
        fill: async (text) => {
          fillArg = text;
        },
      });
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
    locator: () =>
      locatorStub(true, {
        isEditable: async () => false,
        evaluate: async (fn, arg) => {
          if (arg === undefined) return fn({ tagName: 'DIV' });
          textArg = arg;
          return undefined;
        },
      }),
  };
  await applyPlaywrightAction(page, { type: 'modify-dom', selector: 'p', text: 'hi' });
  assert.equal(textArg, 'hi');
});

test('unknown action type is a no-op', async () => {
  await applyPlaywrightAction({}, { type: 'nope' });
});
