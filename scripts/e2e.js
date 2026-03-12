const { spawn } = require('child_process');
const http = require('http');

const E2E_PORT = Number(process.env.E2E_PORT) || 31999;
const TASK = 'Test form on https://example.com, edit CSS, demo visually, use playwright';

function postAnalyze(port) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ task: TASK });
    const req = http.request(
      {
        hostname: 'localhost',
        port,
        path: '/analyze',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        timeout: 120000,
      },
      (res) => {
        let data = '';
        res.on('data', (ch) => (data += ch));
        res.on('end', () => {
          try {
            const json = data ? JSON.parse(data) : {};
            if (res.statusCode !== 200) reject(new Error(`HTTP ${res.statusCode}: ${json.error || data}`));
            resolve(json);
          } catch (e) {
            reject(new Error(`Invalid JSON: ${data.slice(0, 200)}`));
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.write(body);
    req.end();
  });
}

function run() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname + '/..',
    env: { ...process.env, PORT: String(E2E_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let started = false;
  child.stdout.on('data', (ch) => {
    if (ch.toString().includes(`on port ${E2E_PORT}`)) started = true;
  });
  child.stderr.on('data', (ch) => {
    if (ch.toString().includes(`on port ${E2E_PORT}`)) started = true;
  });

  function waitForServer(attempts = 30) {
    return new Promise((resolve, reject) => {
      const t = setInterval(() => {
        if (started) {
          clearInterval(t);
          return resolve();
        }
        if (--attempts <= 0) {
          clearInterval(t);
          reject(new Error('Server did not report listening in time'));
        }
      }, 500);
    });
  }

  waitForServer()
    .then(() => postAnalyze(E2E_PORT))
    .then((json) => {
      if (typeof json.url !== 'string') throw new Error('Missing url');
      if (typeof json.beforeDom !== 'string') throw new Error('Missing beforeDom');
      if (typeof json.analysis !== 'object') throw new Error('Missing analysis');
      if (json.url.includes(',')) throw new Error('URL must not contain comma');
      console.log('E2E OK: url=%s, analysis keys=%s', json.url, Object.keys(json.analysis || {}).join(','));
    })
    .catch((err) => {
      console.error('E2E FAIL:', err.message);
      process.exit(1);
    })
    .finally(() => {
      child.kill('SIGTERM');
    });
}

run();
