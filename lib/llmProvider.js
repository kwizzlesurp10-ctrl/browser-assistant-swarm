/**
 * Open LLM layer — Ollama by default; optional vLLM (OpenAI-compatible) endpoint.
 */

const DEFAULT_OLLAMA_GENERATE = 'http://localhost:11434/api/generate';
const DEFAULT_OLLAMA_TAGS = 'http://localhost:11434/api/tags';
const DEFAULT_MODEL = 'llama3.2';

const RECOMMENDED_MODELS = [
  'llama3.2',
  'llama3.1',
  'llama3.1:8b',
  'mistral',
  'mistral:latest',
];

/**
 * @returns {{
 *   provider: string;
 *   model: string;
 *   ollamaGenerateUrl: string;
 *   ollamaTagsUrl: string;
 *   vllmBaseUrl: string | null;
 *   vllmApiKey: string | null;
 * }}
 */
function getLlmConfig() {
  const model = (process.env.OLLAMA_MODEL || process.env.MODEL || DEFAULT_MODEL).trim();
  const generateUrl = (process.env.OLLAMA_URL || DEFAULT_OLLAMA_GENERATE).trim();
  const tagsUrl = (process.env.OLLAMA_TAGS_URL || DEFAULT_OLLAMA_TAGS).trim();
  const provider = (process.env.LLM_PROVIDER || 'ollama').trim().toLowerCase();
  const vllmBaseUrl = process.env.VLLM_BASE_URL?.trim() || null;
  const vllmApiKey = process.env.VLLM_API_KEY?.trim() || null;

  return {
    provider: vllmBaseUrl ? provider : 'ollama',
    model,
    ollamaGenerateUrl: generateUrl,
    ollamaTagsUrl: tagsUrl,
    vllmBaseUrl,
    vllmApiKey,
  };
}

/**
 * @param {string} prompt
 * @param {ReturnType<typeof getLlmConfig>} config
 */
async function callOllamaGenerate(prompt, config) {
  const response = await fetch(config.ollamaGenerateUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model,
      prompt,
      stream: false,
      format: 'json',
    }),
  });
  if (!response.ok) throw new Error(`Ollama error: ${response.statusText}`);
  const data = await response.json();
  return JSON.parse(data.response);
}

/**
 * @param {string} prompt
 * @param {ReturnType<typeof getLlmConfig>} config
 */
async function callVllmChat(prompt, config) {
  if (!config.vllmBaseUrl) throw new Error('VLLM_BASE_URL not set');
  const base = config.vllmBaseUrl.replace(/\/$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (config.vllmApiKey) headers.Authorization = `Bearer ${config.vllmApiKey}`;

  const response = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: 'system',
          content: 'Reply with valid JSON only. No markdown fences.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
    }),
  });
  if (!response.ok) throw new Error(`vLLM error: ${response.statusText}`);
  const data = await response.json();
  const text = data.choices?.[0]?.message?.content ?? '';
  return JSON.parse(text);
}

/**
 * @param {ReturnType<typeof getLlmConfig>} [config]
 */
function createLlmClient(config = getLlmConfig()) {
  return async function callLlm(prompt) {
    try {
      if (config.provider === 'vllm' && config.vllmBaseUrl) {
        return await callVllmChat(prompt, config);
      }
      return await callOllamaGenerate(prompt, config);
    } catch (error) {
      console.error('LLM Error:', error);
      return null;
    }
  };
}

/**
 * @param {ReturnType<typeof getLlmConfig>} [config]
 */
async function probeLlm(config = getLlmConfig()) {
  if (config.provider === 'vllm' && config.vllmBaseUrl) {
    try {
      const base = config.vllmBaseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/v1/models`);
      if (!res.ok) return { ok: false, error: res.statusText, provider: 'vllm' };
      const body = await res.json();
      const models = (body.data || []).map((m) => m.id);
      return {
        ok: true,
        provider: 'vllm',
        models,
        modelReady: models.some((id) => id.includes(config.model)),
      };
    } catch (err) {
      return { ok: false, provider: 'vllm', error: err.message };
    }
  }

  try {
    const res = await fetch(config.ollamaTagsUrl);
    if (!res.ok) return { ok: false, error: res.statusText, provider: 'ollama' };
    const tags = await res.json();
    const models = (tags.models || []).map((m) => m.name);
    return {
      ok: true,
      provider: 'ollama',
      models,
      modelReady: models.some((n) => n.includes(config.model)),
    };
  } catch (err) {
    return { ok: false, provider: 'ollama', error: err.message };
  }
}

module.exports = {
  DEFAULT_MODEL,
  RECOMMENDED_MODELS,
  getLlmConfig,
  createLlmClient,
  probeLlm,
};
