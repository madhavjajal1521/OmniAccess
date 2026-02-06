document.getElementById("openDashboard").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (tab) {
    chrome.sidePanel.open({ tabId: tab.id });
  }
});

// Audio Assistance toggle button
const toggleAudioBtn = document.getElementById("toggleAudio");

// Load current audio preference and update button
chrome.storage.local.get(["voiceEnabled"], (result) => {
  const isEnabled = result.voiceEnabled !== false; // Default true
  updateAudioButton(isEnabled);
});

toggleAudioBtn.addEventListener("click", async () => {
  // Get current state
  const result = await chrome.storage.local.get(["voiceEnabled"]);
  const currentState = result.voiceEnabled !== false;
  const newState = !currentState;

  // Save new state
  await chrome.storage.local.set({ voiceEnabled: newState });

  // Update button appearance
  updateAudioButton(newState);
});

function updateAudioButton(isEnabled) {
  if (isEnabled) {
    toggleAudioBtn.textContent = "Audio: ON";
    toggleAudioBtn.style.background = "rgba(16, 185, 129, 0.2)";
    toggleAudioBtn.style.color = "#10b981";
  } else {
    toggleAudioBtn.textContent = "Audio: OFF";
    toggleAudioBtn.style.background = "rgba(239, 68, 68, 0.2)";
    toggleAudioBtn.style.color = "#ef4444";
  }
}
