const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, '..', 'public');

test('dashboard shell loads assets and controls', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  assert.match(html, /href="\/app\.css"/);
  assert.match(html, /src="\/app\.js"/);
  assert.match(html, /OpenComet Browser Assistant/);
  assert.match(html, /id="run-analyze"/);
  assert.match(html, /id="run-assist"/);
  assert.match(html, /id="steps-timeline"/);
  assert.match(html, /id="live-log"/);
  assert.match(html, /id="open-result-tab-checkbox"/);
  assert.match(html, /id="open-result-tab"/);
  assert.match(html, /id="shot-before"/);
  assert.match(html, /id="dom-nav-root"/);
  assert.match(html, /id="dom-filter"/);
});

test('app module mounts DOM navigator', () => {
  const js = fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8');
  assert.match(js, /mountDomNavigator/);
  assert.match(js, /dom-nav-select/);
});

test('server serves lib for browser selector module', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /app\.use\('\/lib'/);
});

test('app module wires analyze and assist requests', () => {
  const js = fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8');
  assert.match(js, /postJson\('\/analyze'/);
  assert.match(js, /postJson\('\/assist'/);
  assert.match(js, /fetch\('\/api\/health'/);
  assert.match(js, /onAnalyzeComplete/);
  assert.match(js, /openResultInNewTab/);
  assert.doesNotMatch(js, /preparePendingResultTab/);
  assert.doesNotMatch(js, /about:blank/);
  assert.match(js, /refreshScreenshots/);
});

test('server exposes health and opencomet stack', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /app\.get\('\/api\/health'/);
  assert.match(server, /app\.get\('\/api\/opencomet\/stack'/);
  assert.match(server, /OPENCOMET_PRODUCT/);
  assert.match(server, /createLlmClient/);
  assert.match(server, /screenshotsDir: SCREENSHOTS_DIR/);
});

test('analyze flow captures before and after screenshots', () => {
  const analyze = fs.readFileSync(
    path.join(__dirname, '..', 'lib', 'runAnalyzeMultiStep.js'),
    'utf8'
  );
  assert.match(analyze, /capturePhaseScreenshot/);
  assert.match(analyze, /phase: 'after'/);
});
