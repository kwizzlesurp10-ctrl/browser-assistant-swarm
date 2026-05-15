const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { loadEnvFile } = require('../lib/loadEnv');

test('loadEnvFile sets unset keys only', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencomet-env-'));
  const envPath = path.join(dir, '.env');
  fs.writeFileSync(envPath, 'OPENCOMET_TEST_VAR=from_file\n');
  const prev = process.env.OPENCOMET_TEST_VAR;
  delete process.env.OPENCOMET_TEST_VAR;
  loadEnvFile(envPath);
  assert.equal(process.env.OPENCOMET_TEST_VAR, 'from_file');
  process.env.OPENCOMET_TEST_VAR = 'override';
  loadEnvFile(envPath);
  assert.equal(process.env.OPENCOMET_TEST_VAR, 'override');
  if (prev === undefined) delete process.env.OPENCOMET_TEST_VAR;
  else process.env.OPENCOMET_TEST_VAR = prev;
  fs.rmSync(dir, { recursive: true, force: true });
});
