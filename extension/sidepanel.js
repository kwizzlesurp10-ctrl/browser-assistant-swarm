const chatContainer = document.getElementById('chat-container');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const status = document.getElementById('status');

const BACKEND_URL = 'http://localhost:3000/assist';

function setStatus(line, detail = '') {
  status.innerHTML = detail ? `<strong>${line}</strong> — ${detail}` : `<strong>${line}</strong>`;
}

function setBusy(busy) {
  sendBtn.disabled = busy;
  userInput.disabled = busy;
}

function addMessage(text, isUser = false, variant = '') {
  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${isUser ? 'user-message' : 'ai-message'}${variant ? ` ${variant}` : ''}`;
  msgDiv.textContent = text;
  chatContainer.appendChild(msgDiv);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

sendBtn.addEventListener('click', async () => {
  const text = userInput.value.trim();
  if (!text || sendBtn.disabled) return;

  addMessage(text, true);
  userInput.value = '';
  setBusy(true);
  setStatus('Working', 'contacting model');

  await runTaskLoop(text);

  setBusy(false);
  setStatus('Ready', 'waiting for input');
  userInput.focus();
});

async function runTaskLoop(taskText) {
  let isDone = false;
  let currentTask = taskText;
  let round = 0;

  while (!isDone) {
    round += 1;
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab) throw new Error('No active tab found');

      setStatus(`Step ${round}`, 'reading page DOM');
      const domResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getDOM' });
      const { html } = domResponse || {};

      if (!html) throw new Error('Could not retrieve DOM');

      setStatus(`Step ${round}`, 'model deciding next actions');
      const aiResponse = await fetch(BACKEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: currentTask, html, url: tab.url }),
      });

      if (!aiResponse.ok) throw new Error(`Backend error: ${aiResponse.statusText}`);

      const data = await aiResponse.json();

      if (data.analysis && data.analysis.reasoning) {
        addMessage(data.analysis.reasoning, false);
      }

      if (data.actions && data.actions.length > 0) {
        setStatus(`Step ${round}`, `running ${data.actions.length} action(s) on tab`);
        await chrome.tabs.sendMessage(tab.id, { action: 'executeActions', actions: data.actions });
      }

      isDone = data.analysis ? data.analysis.done : true;

      if (!isDone) {
        setStatus(`Step ${round}`, 'preparing next pass');
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.error('Loop Error:', error);
      addMessage(`Error: ${error.message}`, false, 'error');
      isDone = true;
    }
  }
}

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendBtn.click();
  }
});
