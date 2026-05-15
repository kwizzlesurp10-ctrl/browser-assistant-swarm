console.log('Browser Assistant Swarm content script loaded');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getDOM') {
    sendResponse({ html: document.documentElement.outerHTML });
  } else if (request.action === 'executeActions') {
    const { actions } = request;
    executeActions(actions).then(() => {
      sendResponse({ success: true });
    });
  }
  return true;
});

async function executeActions(actions) {
  for (const action of actions) {
    console.log('Executing AI action:', action);
    switch (action.type) {
      case 'inject-css':
        const style = document.createElement('style');
        style.innerHTML = action.value;
        document.head.appendChild(style);
        break;
        
      case 'modify-dom':
        const target = document.querySelector(action.selector);
        if (target) {
          highlightElement(target);
          if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
            target.value = action.text;
            target.placeholder = `AI: ${action.text}`;
          } else {
            target.innerText = action.text;
          }
        }
        break;

      case 'click':
        const btn = document.querySelector(action.selector);
        if (btn) {
          highlightElement(btn, '#ffc107'); // Amber for clicks
          btn.click();
        }
        break;

      case 'navigate':
        window.location.href = action.url;
        break;
        
      default:
        console.warn('AI Action: Unknown action type:', action.type);
    }
    // Small delay between actions
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

function highlightElement(el, color = '#007bff') {
  const originalBorder = el.style.border;
  const originalTransition = el.style.transition;
  
  el.style.transition = 'border 0.3s ease';
  el.style.border = `4px solid ${color}`;
  
  setTimeout(() => {
    el.style.border = '4px solid #28a745';
  }, 300);

  setTimeout(() => {
    el.style.border = originalBorder;
    el.style.transition = originalTransition;
  }, 3000);
}
