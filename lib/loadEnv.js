const fs = require('fs');
const path = require('path');

/**
 * Load KEY=VALUE lines from a .env file (no extra dependency).
 * Does not override variables already set in the environment.
 * @param {string} filePath
 */
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) {
      if (/^OLLAMA_/i.test(trimmed)) {
        console.warn(
          `[loadEnv] Ignoring malformed line (missing '='): ${trimmed.slice(0, 60)}`
        );
      }
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(__dirname, '..', '.env'));

module.exports = { loadEnvFile };
