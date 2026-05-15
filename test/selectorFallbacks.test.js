const test = require('node:test');
const assert = require('node:assert/strict');
const {
  expandSelectorAttempts,
  resolveFirstLocator,
} = require('../lib/selectorFallbacks');

test('expandSelectorAttempts adds textarea fallbacks for input[name=q]', () => {
  const attempts = expandSelectorAttempts("input[name='q']");
  assert.ok(attempts.includes("input[name='q']"));
  assert.ok(attempts.includes('textarea[name="q"]'));
  assert.ok(attempts.includes('#APjFqb'));
  assert.ok(!attempts.includes('[name="q"]'));
});

test('expandSelectorAttempts maps bare [name=q] to textarea only', () => {
  const attempts = expandSelectorAttempts('[name="q"]');
  assert.deepEqual(attempts, ['textarea[name="q"]', '#APjFqb', 'textarea#APjFqb']);
});

test('expandSelectorAttempts deduplicates', () => {
  const attempts = expandSelectorAttempts('textarea[name="q"]');
  assert.equal(new Set(attempts).size, attempts.length);
});

test('resolveFirstLocator skips hidden input[name=q] for editable fields', async () => {
  const page = {
    locator: (sel) => {
      if (sel !== '[name="q"]' && sel !== 'textarea[name="q"]') {
        return { count: async () => 0, nth: () => ({}) };
      }
      if (sel === '[name="q"]') {
        return {
          count: async () => 1,
          nth: () => ({
            isVisible: async () => false,
            isEditable: async () => false,
            evaluate: async () => false,
          }),
        };
      }
      return {
        count: async () => 1,
        nth: () => ({
          isVisible: async () => true,
          isEditable: async () => true,
          evaluate: async (fn) => fn({ tagName: 'TEXTAREA', disabled: false, readOnly: false }),
        }),
      };
    },
  };

  const resolved = await resolveFirstLocator(page, '[name="q"]', { requireEditable: true });
  assert.equal(resolved?.selector, 'textarea[name="q"]');
});
