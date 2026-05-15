/**
 * Ollama vision chat — requires a multimodal model (llava, llama3.2-vision, moondream, …).
 */

const { formatVisionError } = require('./visionErrors');

const DEFAULT_CHAT_URL = 'http://localhost:11434/api/chat';
const DEFAULT_VISION_MODEL = 'llava';
const DEFAULT_MAX_IMAGE_BYTES = 750_000;
const FALLBACK_VISION_TASK =
  'Describe what you see in this browser tab screenshot in clear prose.';

function visionModel() {
  return (process.env.OLLAMA_VISION_MODEL || DEFAULT_VISION_MODEL).trim();
}

function visionMaxImageBytes() {
  const n = Number(process.env.VISION_MAX_IMAGE_BYTES);
  return Number.isFinite(n) && n > 50_000 ? Math.min(n, 2_000_000) : DEFAULT_MAX_IMAGE_BYTES;
}

function ollamaChatUrl() {
  return (process.env.OLLAMA_CHAT_URL || DEFAULT_CHAT_URL).trim();
}

function isMoondreamModel(model) {
  return /moondream/i.test(String(model || ''));
}

/**
 * Moondream often returns empty when the prompt uses blank-line blocks like "\n\nPage URL:".
 * Keep URL and outline on the same flow of text (no "\n\n" separators after the task).
 * @param {{ task: string; url?: string; outlineText?: string; model?: string }} opts
 */
function buildVisionUserContent(opts) {
  const userTask = opts.task?.trim() || FALLBACK_VISION_TASK;
  let text = userTask.replace(/\s+$/, '');
  if (!/[.!?]$/.test(text)) text += '.';

  if (opts.url) {
    text += ` The page URL is ${opts.url}.`;
  }

  const outline = opts.outlineText?.trim();
  if (outline && !isMoondreamModel(opts.model)) {
    text += ` Supplementary DOM outline: ${outline.replace(/\s+/g, ' ').slice(0, 2000)}`;
  }

  return text;
}

/**
 * @param {Record<string, unknown>} data
 */
function extractVisionContent(data) {
  const raw = data?.message?.content ?? data?.response ?? '';
  return String(raw)
    .replace(/^!!!IMAGE!!!\s*/i, '')
    .trim();
}

/**
 * @param {string} model
 * @param {string} content
 * @param {string} imageBase64
 */
async function requestVisionChat(model, content, imageBase64) {
  const response = await fetch(ollamaChatUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        {
          role: 'user',
          content,
          images: [imageBase64],
        },
      ],
      options: {
        temperature: 0.2,
        num_predict: 512,
      },
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => response.statusText);
    throw new Error(formatVisionError(response.status, detail, model));
  }

  return response.json();
}

/**
 * @param {string} dataUrlOrBase64
 */
function stripBase64(dataUrlOrBase64) {
  const raw = String(dataUrlOrBase64 || '');
  const match = raw.match(/^data:image\/\w+;base64,(.+)$/);
  return match ? match[1] : raw;
}

/**
 * @param {{ task: string; imageBase64: string; url?: string; outlineText?: string }} opts
 */
async function describeScreenshot(opts) {
  const { task, url, outlineText } = opts;
  const imageBase64 = stripBase64(opts.imageBase64);
  if (!imageBase64) throw new Error('Screenshot image is empty');

  const byteLen = Buffer.byteLength(imageBase64, 'base64');
  const maxBytes = visionMaxImageBytes();
  if (byteLen > maxBytes) {
    throw new Error(
      `Screenshot is too large for Ollama (${byteLen} bytes, max ${maxBytes}). ` +
        'Reload the extension (it now compresses captures) or set VISION_MAX_IMAGE_BYTES.'
    );
  }

  const model = visionModel();
  const primaryContent = buildVisionUserContent({
    task,
    url,
    outlineText,
    model,
  });

  let data = await requestVisionChat(model, primaryContent, imageBase64);
  let description = extractVisionContent(data);

  if (!description) {
    data = await requestVisionChat(model, FALLBACK_VISION_TASK, imageBase64);
    description = extractVisionContent(data);
    if (description && url) {
      description += `\n\n(Page URL: ${url})`;
    }
  }

  if (!description) {
    const evalCount = data?.eval_count;
    throw new Error(
      'Vision model returned an empty description. Try reloading the extension, a smaller browser window, or `ollama pull moondream` with OLLAMA_VISION_MODEL=moondream.' +
        (evalCount !== undefined ? ` (eval_count=${evalCount})` : '')
    );
  }

  return { description, model };
}

module.exports = {
  visionModel,
  visionMaxImageBytes,
  ollamaChatUrl,
  stripBase64,
  buildVisionUserContent,
  extractVisionContent,
  isMoondreamModel,
  describeScreenshot,
};
