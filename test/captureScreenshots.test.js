const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { capturePhaseScreenshot, screenshotUrls } = require('../lib/captureScreenshots');

test('capturePhaseScreenshot writes png files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bas-shots-'));
  const page = {
    screenshot: async ({ path: filePath }) => {
      fs.writeFileSync(filePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    },
  };
  const before = await capturePhaseScreenshot(page, dir, 'before');
  const after = await capturePhaseScreenshot(page, dir, 'after');
  assert.strictEqual(before.publicPath, '/screenshots/before.png');
  assert.strictEqual(after.publicPath, '/screenshots/after.png');
  assert.ok(fs.existsSync(path.join(dir, 'before.png')));
  assert.ok(fs.existsSync(path.join(dir, 'after.png')));
});

test('screenshotUrls returns public paths and timestamp', () => {
  const urls = screenshotUrls('/tmp/shots', 12345);
  assert.strictEqual(urls.before, '/screenshots/before.png');
  assert.strictEqual(urls.after, '/screenshots/after.png');
  assert.strictEqual(urls.capturedAt, 12345);
});
