const { spawn } = require('child_process');
const http = require('http');
const net = require('net');
const { chromium } = require('playwright');

const TASK = 'Open https://example.com and confirm the page loads, use playwright';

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
        hostname: '127.0.0.1',
        port,
        path: '/analyze',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        timeout: 120000,
      },
      (res) => {
        let data = '';
        res.on('data', (ch) => {
          data += ch;
        });
        res.on('end', () => {
          try {
            const json = data ? JSON.parse(data) : {};
            if (res.statusCode !== 200) {
              reject(new Error(`HTTP ${res.statusCode}: ${json.error || data}`));
            } else {
              resolve(json);
            }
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

async function main() {
  const port =
    process.env.E2E_PORT !== undefined && String(process.env.E2E_PORT).trim() !== ''
      ? Number(process.env.E2E_PORT)
      : await reserveFreePort();
  if (!Number.isFinite(port) || port <= 0) throw new Error('Invalid E2E_PORT');

  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname + '/..',
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let bootLog = '';
  let started = false;
  function onBoot(chunk) {
    bootLog += chunk.toString();
    if (bootLog.includes(`on port ${port}`)) started = true;
  }
  child.stdout.on('data', onBoot);
  child.stderr.on('data', onBoot);

  for (let i = 0; i < 80 && !started; i++) {
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!started) {
    child.kill('SIGTERM');
    throw new Error(`Server did not start.\n${bootLog.slice(-2000)}`);
  }

  const headless = process.env.LIVE_HEADED === '1' ? false : true;
  const browser = await chromium.launch({ headless });
  try {
    const page = await browser.newPage();
    await page.goto('https://example.com/', { waitUntil: 'domcontentloaded' });
    const title = await page.title();
    if (!/example domain/i.test(title)) {
      throw new Error(`Live browser sanity check failed, title was: ${title}`);
    }

    const json = await postAnalyze(port);
    if (typeof json.url !== 'string') throw new Error('Missing url');
    if (typeof json.beforeDom !== 'string') throw new Error('Missing beforeDom');
    if (!Array.isArray(json.steps)) throw new Error('Missing steps array from multi-step analyze');
    console.log(
      'E2E LIVE OK: title=%s, analyze steps=%s',
      title,
      json.steps.length
    );
  } finally {
    await browser.close();
    child.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('E2E LIVE FAIL:', err.message);
  process.exit(1);
});
