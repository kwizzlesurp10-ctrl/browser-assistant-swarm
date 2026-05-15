const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isGoogleSearchSubmitSelector,
} = require('../lib/googleSearch');
const { applyPlaywrightAction } = require('../lib/applyPlaywrightAction');

test('isGoogleSearchSubmitSelector detects btnK and search submit patterns', () => {
  assert.equal(isGoogleSearchSubmitSelector('input[name="btnK"]'), true);
  assert.equal(isGoogleSearchSubmitSelector('Google Search'), true);
  assert.equal(isGoogleSearchSubmitSelector('#APjFqb'), false);
});

test('click on btnK submits via Enter on search field', async () => {
  let pressed = false;
  const page = {
    locator: (sel) => {
      const isSearch = sel === 'textarea[name="q"]';
      const node = {
        count: async () => 1,
        isVisible: async () => isSearch,
        isEditable: async () => isSearch,
        press: async (key) => {
          if (isSearch && key === 'Enter') pressed = true;
        },
        scrollIntoViewIfNeeded: async () => {},
        click: async () => {
          throw new Error('should not reach click for btnK');
        },
        evaluate: async () => isSearch,
      };
      return {
        count: async () => (isSearch ? 1 : 0),
        nth: () => node,
        first: () => node,
      };
    },
    waitForTimeout: async () => {},
  };

  const result = await applyPlaywrightAction(page, {
    type: 'click',
    selector: 'input[name="btnK"]',
  });
  assert.equal(result.ok, true);
  assert.equal(result.method, 'enter');
  assert.equal(pressed, true);
});

test('press Enter on search field', async () => {
  let keyPressed = '';
  const page = {
    locator: () => {
      const node = {
        isVisible: async () => true,
        isEditable: async () => true,
        evaluate: async () => true,
        press: async (key) => {
          keyPressed = key;
        },
      };
      return { count: async () => 1, nth: () => node, first: () => node };
    },
  };
  const result = await applyPlaywrightAction(page, {
    type: 'press',
    selector: 'textarea[name="q"]',
    key: 'Enter',
  });
  assert.equal(result.ok, true);
  assert.equal(keyPressed, 'Enter');
});
