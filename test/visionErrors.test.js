const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatVisionError } = require('../lib/visionErrors');

test('formatVisionError adds hints for GGML_ASSERT crashes', () => {
  const msg = formatVisionError(
    500,
    '{"error":"llama runner process has terminated: GGML_ASSERT(buffer) failed"}',
    'llava'
  );
  assert.match(msg, /moondream/i);
  assert.match(msg, /GGML_ASSERT|crashed/i);
});
