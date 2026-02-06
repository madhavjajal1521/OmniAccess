document.getElementById('openDashboard').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab) {
        chrome.sidePanel.open({ tabId: tab.id });
    }
});

document.getElementById('toggleAudio').addEventListener('click', () => {
    alert("Audio Feedback Toggled (Implementation in Phase 4)");
});
