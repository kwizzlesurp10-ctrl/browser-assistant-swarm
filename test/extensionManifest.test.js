const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const extDir = path.join(__dirname, '..', 'extension');

test('manifest registers content_scripts for https pages', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.ok(Array.isArray(manifest.content_scripts));
  const matches = manifest.content_scripts.flatMap((c) => c.js || []);
  assert.ok(matches.includes('content.js'));
  assert.ok(
    manifest.content_scripts.some((c) =>
      (c.matches || []).some((m) => m.includes('https://'))
    )
  );
});

test('background bridges tab messages via tabBridge', () => {
  const bg = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8');
  assert.match(bg, /importScripts\('tabBridge\.js'\)/);
  assert.match(bg, /opencomet-tab/);
});

test('tabBridge recovers from bfcache channel errors', () => {
  const bridge = fs.readFileSync(path.join(extDir, 'tabBridge.js'), 'utf8');
  assert.match(bridge, /invokeTabApi/);
  assert.match(bridge, /BF_CACHE_RE|bfcache/i);
  assert.match(bridge, /__OPENCOMET_API__/);
  assert.match(bridge, /wakeTab/);
});

test('content script exposes injection API for tabBridge', () => {
  const content = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
  assert.match(content, /__OPENCOMET_API__/);
  assert.match(content, /capturePageForAssist/);
});

test('content script avoids duplicate listeners', () => {
  const content = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
  assert.match(content, /__OPENCOMET_ON_MESSAGE__/);
  assert.match(content, /removeListener/);
  assert.match(content, /pageshow/);
});

test('content script supports scroll and interactable outline', () => {
  const content = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
  assert.match(content, /case 'scroll'/);
  assert.match(content, /collectInteractables/);
  assert.match(content, /scrollIntoView/);
});

test('sidepanel uses runtime bridge not raw sendMessage', () => {
  const panel = fs.readFileSync(path.join(extDir, 'sidepanel.js'), 'utf8');
  assert.match(panel, /requestTabAction/);
  assert.doesNotMatch(panel, /chrome\.tabs\.sendMessage/);
});
