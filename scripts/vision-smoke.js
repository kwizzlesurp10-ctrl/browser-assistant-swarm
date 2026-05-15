#!/usr/bin/env node
/**
 * Quick Ollama vision smoke test (1×1 PNG).
 * Usage: node scripts/vision-smoke.js
 */
require('../lib/loadEnv');
const { describeScreenshot, visionModel } = require('../lib/visionLlm');

const PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function main() {
  const model = visionModel();
  console.log(`Testing vision model: ${model}`);
  const result = await describeScreenshot({
    task: 'What color is this image? Reply in one short sentence.',
    imageBase64: PIXEL_PNG,
    url: 'https://example.com',
  });
  console.log('OK:', result.description);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
