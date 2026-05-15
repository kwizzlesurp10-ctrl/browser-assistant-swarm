const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  stripBase64,
  visionModel,
  buildVisionUserContent,
  extractVisionContent,
} = require('../lib/visionLlm');
const { saveTabScreenshot, TAB_FILE } = require('../lib/saveTabScreenshot');
const fs = require('fs');
const path = require('path');
const os = require('os');

test('stripBase64 removes data URL prefix', () => {
  assert.equal(stripBase64('data:image/png;base64,abc123'), 'abc123');
  assert.equal(stripBase64('abc123'), 'abc123');
});

test('saveTabScreenshot writes tab.png', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencomet-shot-'));
  const tiny = Buffer.from('fakepng').toString('base64');
  const out = saveTabScreenshot(dir, tiny);
  assert.equal(out.publicPath, `/screenshots/${TAB_FILE}`);
  assert.ok(fs.existsSync(out.filePath));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('buildVisionUserContent inlines URL (no blank-line Page URL block)', () => {
  const text = buildVisionUserContent({
    task: 'describe current open tab',
    url: 'https://google.com',
    model: 'moondream',
  });
  assert.ok(!text.includes('\n\nPage URL'));
  assert.match(text, /describe current open tab\.\s+The page URL is https:\/\/google\.com\./);
});

test('buildVisionUserContent skips outline for moondream', () => {
  const text = buildVisionUserContent({
    task: 'describe tab',
    outlineText: 'Title: Example',
    model: 'moondream',
  });
  assert.ok(!text.includes('DOM outline'));
});

test('extractVisionContent strips moondream image marker', () => {
  assert.equal(
    extractVisionContent({ message: { content: '!!!IMAGE!!! A red square.' } }),
    'A red square.'
  );
});

test('visionModel defaults to llava', () => {
  const prev = process.env.OLLAMA_VISION_MODEL;
  delete process.env.OLLAMA_VISION_MODEL;
  assert.equal(visionModel(), 'llava');
  if (prev === undefined) delete process.env.OLLAMA_VISION_MODEL;
  else process.env.OLLAMA_VISION_MODEL = prev;
});
