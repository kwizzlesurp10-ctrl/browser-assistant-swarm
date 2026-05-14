// Allows users to open the side panel by clicking on the action icon
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

chrome.runtime.onInstalled.addListener(() => {
  console.log('DOMAnalyzer Browser Assistant installed.');
});
