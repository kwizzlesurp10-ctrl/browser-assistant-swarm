const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isGoogleSearchUrl,
  taskRequestsGoogleSearch,
  normalizeAssistActions,
} = require('../lib/googlePage');

test('isGoogleSearchUrl matches google.com', () => {
  assert.equal(isGoogleSearchUrl('https://www.google.com/'), true);
  assert.equal(isGoogleSearchUrl('https://example.com'), false);
});

test('normalizeAssistActions maps [name=q] to textarea on Google', () => {
  const actions = normalizeAssistActions(
    [{ type: 'modify-dom', selector: '[name="q"]', text: 'cats' }],
    'https://www.google.com/',
    'search for cats'
  );
  assert.equal(actions[0].selector, 'textarea[name="q"]');
});

test('normalizeAssistActions blocks search fill when user did not ask to search', () => {
  const actions = normalizeAssistActions(
    [{ type: 'modify-dom', selector: 'textarea[name="q"]', text: 'cats' }],
    'https://www.google.com/',
    'click the Images link'
  );
  assert.equal(actions.length, 0);
});

test('normalizeAssistActions converts btnK click to Enter press', () => {
  const actions = normalizeAssistActions(
    [{ type: 'click', selector: 'input[name="btnK"]' }],
    'https://www.google.com/',
    'search for dogs'
  );
  assert.equal(actions[0].type, 'press');
  assert.equal(actions[0].selector, 'textarea[name="q"]');
});

test('taskRequestsGoogleSearch detects explicit search intent', () => {
  assert.equal(taskRequestsGoogleSearch('search for python tutorials'), true);
  assert.equal(taskRequestsGoogleSearch('open the Images tab'), false);
});
