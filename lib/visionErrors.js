/**
 * @param {number} status
 * @param {string} detail
 * @param {string} model
 */
function formatVisionError(status, detail, model) {
  const body = detail.toLowerCase();
  const hints = [];

  if (
    body.includes('ggml_assert') ||
    body.includes('runner process has terminated') ||
    body.includes('buffer')
  ) {
    hints.push(
      'Ollama crashed loading the image (often out of GPU/RAM or image too large).',
      'Reload the extension, retry on a smaller window, or use a lighter vision model:',
      '  ollama pull moondream',
      '  OLLAMA_VISION_MODEL=moondream',
      'For llava: ollama pull llava && ollama run llava (smoke test), then restart ollama serve.'
    );
  }

  if (body.includes('not found') || body.includes('does not support')) {
    hints.push(`Pull the model: ollama pull ${model}`);
  }

  const message = [`Vision model error (${status}): ${detail.trim()}`];
  if (hints.length) message.push('', 'Try:', ...hints.map((h) => `• ${h}`));
  else message.push('', `Pull a vision model: ollama pull ${model}`);

  return message.join('\n');
}

module.exports = { formatVisionError };
