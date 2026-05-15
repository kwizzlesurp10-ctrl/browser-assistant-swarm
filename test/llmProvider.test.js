const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getLlmConfig, RECOMMENDED_MODELS } = require('../lib/llmProvider');

test('getLlmConfig defaults to ollama and llama3.2', () => {
  const saved = {
    OLLAMA_MODEL: process.env.OLLAMA_MODEL,
    MODEL: process.env.MODEL,
    VLLM_BASE_URL: process.env.VLLM_BASE_URL,
    LLM_PROVIDER: process.env.LLM_PROVIDER,
  };
  delete process.env.OLLAMA_MODEL;
  delete process.env.MODEL;
  delete process.env.VLLM_BASE_URL;
  process.env.LLM_PROVIDER = 'ollama';
  const cfg = getLlmConfig();
  assert.equal(cfg.provider, 'ollama');
  assert.equal(cfg.model, 'llama3.2');
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test('getLlmConfig reads OLLAMA_MODEL and vLLM', () => {
  const saved = {
    OLLAMA_MODEL: process.env.OLLAMA_MODEL,
    VLLM_BASE_URL: process.env.VLLM_BASE_URL,
    LLM_PROVIDER: process.env.LLM_PROVIDER,
  };
  process.env.OLLAMA_MODEL = 'mistral';
  process.env.VLLM_BASE_URL = 'http://127.0.0.1:8000';
  process.env.LLM_PROVIDER = 'vllm';
  const cfg = getLlmConfig();
  assert.equal(cfg.model, 'mistral');
  assert.equal(cfg.vllmBaseUrl, 'http://127.0.0.1:8000');
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test('recommended models include llama3.1 and mistral', () => {
  assert.ok(RECOMMENDED_MODELS.some((m) => m.includes('llama3.1')));
  assert.ok(RECOMMENDED_MODELS.some((m) => m.includes('mistral')));
});
