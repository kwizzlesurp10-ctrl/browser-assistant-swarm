const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  taskPrefersVision,
  taskPrefersVisionOnly,
  taskHasDomActionIntent,
} = require('../extension/visionIntent');

test('describe current open tab uses vision', () => {
  assert.equal(taskPrefersVision('describe current open tab'), true);
});

test('describe this page uses vision', () => {
  assert.equal(taskPrefersVision('describe this page'), true);
});

test('screenshot phrasing uses vision', () => {
  assert.equal(taskPrefersVision('take a screenshot and tell me'), true);
});

test('click button does not use vision', () => {
  assert.equal(taskPrefersVision('click the sign in button'), false);
});

test('taskHasDomActionIntent detects scroll and click', () => {
  assert.equal(taskHasDomActionIntent('scroll to the footer and click Contact'), true);
  assert.equal(taskHasDomActionIntent('describe current open tab'), false);
});

test('describe with click uses DOM not vision-only', () => {
  assert.equal(taskPrefersVisionOnly('describe the page then click Sign in'), false);
});

test('summarize the tab uses vision', () => {
  assert.equal(taskPrefersVision('summarize the tab'), true);
});
