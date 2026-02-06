// OmniAccess Background Service Worker
chrome.runtime.onInstalled.addListener(() => {
  console.log("OmniAccess AI Extension Installed");
});

// Listener for messages from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "AI_DESCRIBE") {
    // Phase 3: Implement local inference handling here
  }
});
