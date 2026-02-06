const audioSummary = document.getElementById('audioSummary');
const logs = document.getElementById('logs');
const violationCount = document.getElementById('violationCount');
const healedCount = document.getElementById('healedCount');

let totalHealed = 0;

function addLog(msg, type = 'info') {
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    
    let color = 'var(--text-main)';
    if (type === 'error') color = 'var(--danger)';
    if (type === 'success') color = 'var(--accent)';
    
    entry.innerHTML = `
        <span class="log-time">${new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit' })}</span>
        <span class="log-msg" style="color: ${color}">${msg}</span>
    `;
    
    logs.prepend(entry); // Newest at top
    logs.scrollTop = 0;
}

addLog("OmniAccess System Initialized", 'success');

async function requestScan() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url.startsWith('http')) {
        chrome.tabs.sendMessage(tab.id, { type: "TRIGGER_SCAN" });
        addLog("Manual scan triggered...");
    } else {
        addLog("Restricted page origin", 'error');
    }
}

requestScan();

chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'SCAN_RESULTS') {
        violationCount.textContent = message.violations;
        if (message.healed) {
            totalHealed++;
            healedCount.textContent = totalHealed;
            addLog(`Successfully healed ${message.violations} issue(s)`, 'success');
        } else {
            addLog(`Scan finished: ${message.violations} findings`, 'info');
        }
        
        if (message.summary) {
            audioSummary.textContent = message.summary;
        }
    } else if (message.type === 'SCAN_STATUS') {
        addLog(message.status);
    }
});
