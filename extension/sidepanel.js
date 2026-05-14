const chatContainer = document.getElementById('chat-container');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const status = document.getElementById('status');

const BACKEND_URL = 'http://localhost:3000/assist';

function addMessage(text, isUser = false) {
  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${isUser ? 'user-message' : 'ai-message'}`;
  msgDiv.textContent = text;
  chatContainer.appendChild(msgDiv);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

sendBtn.addEventListener('click', async () => {
  const text = userInput.value.trim();
  if (!text) return;

  addMessage(text, true);
  userInput.value = '';
  status.textContent = 'Thinking...';

  await runTaskLoop(text);
});

async function runTaskLoop(taskText) {
  let isDone = false;
  let currentTask = taskText;

  while (!isDone) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab) throw new Error('No active tab found');

      status.textContent = 'Reading page...';
      const domResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getDOM' });
      const { html } = domResponse || {};

      if (!html) throw new Error('Could not retrieve DOM');

      status.textContent = 'AI deciding next step...';
      const aiResponse = await fetch(BACKEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: currentTask, html, url: tab.url })
      });

      if (!aiResponse.ok) throw new Error(`Backend error: ${aiResponse.statusText}`);

      const data = await aiResponse.json();
      
      if (data.analysis && data.analysis.reasoning) {
        addMessage(data.analysis.reasoning, false);
      }

      if (data.actions && data.actions.length > 0) {
        status.textContent = 'Executing...';
        await chrome.tabs.sendMessage(tab.id, { action: 'executeActions', actions: data.actions });
      }

      isDone = data.analysis ? data.analysis.done : true;
      
      if (!isDone) {
        status.textContent = 'Preparing next step...';
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for page stability
      }

    } catch (error) {
      console.error('Loop Error:', error);
      addMessage(`Error: ${error.message}`, false);
      isDone = true;
    }
  }
  status.textContent = 'Ready';
}

userInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendBtn.click();
});
