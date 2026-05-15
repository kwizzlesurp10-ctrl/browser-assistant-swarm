const fs = require('fs');
const path = require('path');

const MAX_SESSIONS = Number(process.env.AGENT_MEMORY_MAX) > 0
  ? Math.min(Number(process.env.AGENT_MEMORY_MAX), 500)
  : 200;

/**
 * @returns {string}
 */
function memoryFilePath() {
  return (
    process.env.AGENT_MEMORY_PATH ||
    path.join(__dirname, '..', 'data', 'agent-memory.json')
  );
}

/**
 * @returns {{ sessions: object[] }}
 */
function loadMemory() {
  const filePath = memoryFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed.sessions)) return parsed;
    }
  } catch (err) {
    console.warn('agentMemory: could not read file', err.message);
  }
  return { sessions: [] };
}

/**
 * @param {object} entry
 */
function appendSession(entry) {
  const data = loadMemory();
  const session = {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    ...entry,
  };
  data.sessions.unshift(session);
  data.sessions = data.sessions.slice(0, MAX_SESSIONS);

  const filePath = memoryFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return session;
}

/**
 * @param {number} [limit]
 */
function listSessions(limit = 30) {
  const n = Math.min(Math.max(limit, 1), MAX_SESSIONS);
  return loadMemory().sessions.slice(0, n);
}

module.exports = { memoryFilePath, loadMemory, appendSession, listSessions };
