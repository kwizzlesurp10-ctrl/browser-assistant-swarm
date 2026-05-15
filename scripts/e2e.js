const { spawn } = require('child_process');
const http = require('http');
const net = require('net');

const TASK = 'Test form on https://example.com, edit CSS, demo visually, use playwright';

function reserveFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : null;
      server.close(() => {
        if (typeof port === 'number') resolve(port);
        else reject(new Error('Could not reserve a free port'));
      });
    });
    server.on('error', reject);
  });
}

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
  const portPromise =
    process.env.E2E_PORT !== undefined && String(process.env.E2E_PORT).trim() !== ''
      ? Promise.resolve(Number(process.env.E2E_PORT))
      : reserveFreePort();

  portPromise
    .then((E2E_PORT) => {
      if (!Number.isFinite(E2E_PORT) || E2E_PORT <= 0) {
        throw new Error('Invalid E2E_PORT');
      }
      const child = spawn(process.execPath, ['server.js'], {
        cwd: __dirname + '/..',
        env: { ...process.env, PORT: String(E2E_PORT) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let started = false;
      let bootLog = '';
      function onBootChunk(chunk) {
        bootLog += chunk.toString();
        if (bootLog.includes(`on port ${E2E_PORT}`)) started = true;
      }
      child.stdout.on('data', onBootChunk);
      child.stderr.on('data', onBootChunk);

      function waitForServer(attempts = 30) {
        return new Promise((resolve, reject) => {
          const t = setInterval(() => {
            if (started) {
              clearInterval(t);
              return resolve();
            }
            if (--attempts <= 0) {
              clearInterval(t);
              reject(
                new Error(
                  `Server did not report listening in time. Boot log:\n${bootLog.slice(-2000)}`
                )
              );
            }
          }, 500);
        });
      }

      return waitForServer()
        .then(() => postAnalyze(E2E_PORT))
        .then((json) => {
          if (typeof json.url !== 'string') throw new Error('Missing url');
          if (typeof json.beforeDom !== 'string') throw new Error('Missing beforeDom');
          if (typeof json.analysis !== 'object') throw new Error('Missing analysis');
          if (!Array.isArray(json.steps)) throw new Error('Missing steps');
          if (json.url.includes(',')) throw new Error('URL must not contain comma');
          console.log(
            'E2E OK: url=%s, analysis keys=%s, steps=%s',
            json.url,
            Object.keys(json.analysis || {}).join(','),
            json.steps.length
          );
        })
        .finally(() => {
          child.kill('SIGTERM');
        });
    })
    .catch((err) => {
      console.error('E2E FAIL:', err.message);
      process.exit(1);
    });
}

run();
