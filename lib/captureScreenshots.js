const fs = require('fs');
const path = require('path');

const BEFORE_FILE = 'before.png';
const AFTER_FILE = 'after.png';

/**
 * @param {string} dir
 */
function ensureScreenshotDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * @param {import('playwright').Page} page
 * @param {string} filePath
 */
async function writePageScreenshot(page, filePath) {
  await page.screenshot({
    path: filePath,
    type: 'png',
    fullPage: false,
    animations: 'disabled',
  });
}

/**
 * @param {import('playwright').Page} page
 * @param {string} screenshotsDir
 * @param {'before' | 'after'} phase
 */
async function capturePhaseScreenshot(page, screenshotsDir, phase) {
  ensureScreenshotDir(screenshotsDir);
  const file = phase === 'before' ? BEFORE_FILE : AFTER_FILE;
  const filePath = path.join(screenshotsDir, file);
  await writePageScreenshot(page, filePath);
  return {
    phase,
    filePath,
    publicPath: `/screenshots/${file}`,
    capturedAt: Date.now(),
  };
}

/**
 * @param {string} screenshotsDir
 */
function screenshotUrls(screenshotsDir, capturedAt) {
  const ts = capturedAt || Date.now();
  return {
    before: `/screenshots/${BEFORE_FILE}`,
    after: `/screenshots/${AFTER_FILE}`,
    capturedAt: ts,
    dir: screenshotsDir,
  };
}

module.exports = {
  capturePhaseScreenshot,
  screenshotUrls,
  BEFORE_FILE,
  AFTER_FILE,
};
