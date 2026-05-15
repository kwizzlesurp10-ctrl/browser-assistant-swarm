const fs = require('fs');
const path = require('path');
const { stripBase64 } = require('./visionLlm');

const TAB_FILE = 'tab.png';

/**
 * @param {string} screenshotsDir
 * @param {string} imageBase64
 */
function saveTabScreenshot(screenshotsDir, imageBase64) {
  const base64 = stripBase64(imageBase64);
  fs.mkdirSync(screenshotsDir, { recursive: true });
  const filePath = path.join(screenshotsDir, TAB_FILE);
  fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));
  const capturedAt = Date.now();
  return {
    filePath,
    publicPath: `/screenshots/${TAB_FILE}`,
    capturedAt,
  };
}

module.exports = { saveTabScreenshot, TAB_FILE };
