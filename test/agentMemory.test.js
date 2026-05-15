const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { appendSession, listSessions } = require('../lib/agentMemory');

test('appendSession persists and lists runs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencomet-mem-'));
  const prev = process.env.AGENT_MEMORY_PATH;
  process.env.AGENT_MEMORY_PATH = path.join(dir, 'memory.json');

  const first = appendSession({ kind: 'analyze', task: 'test task', url: 'https://example.com' });
  appendSession({ kind: 'assist', task: 'assist task' });

  const sessions = listSessions(10);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].kind, 'assist');
  assert.equal(sessions[1].id, first.id);

  if (prev === undefined) delete process.env.AGENT_MEMORY_PATH;
  else process.env.AGENT_MEMORY_PATH = prev;
  fs.rmSync(dir, { recursive: true, force: true });
});
