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

const voiceToggle = document.getElementById('voiceToggle');

// Load preference
chrome.storage.local.get(['voiceEnabled'], (result) => {
    voiceToggle.checked = result.voiceEnabled !== false; // Default true
});

voiceToggle.addEventListener('change', () => {
    chrome.storage.local.set({ voiceEnabled: voiceToggle.checked });
    addLog(`Audio assistance ${voiceToggle.checked ? 'enabled' : 'disabled'}`, 'info');
});

const rescanBtn = document.getElementById('rescanBtn');

async function requestScan() {
    try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs && tabs[0] && tabs[0].url.startsWith('http')) {
            chrome.tabs.sendMessage(tabs[0].id, { type: "TRIGGER_SCAN" });
            addLog("Manual scan triggered...", 'info');
        } else {
            addLog("Navigate to a webpage to scan.", 'error');
        }
    } catch (e) {
        addLog("Scan Trigger Failed", 'error');
    }
}

rescanBtn.addEventListener('click', () => {
    requestScan();
    addLog("Manual re-scan requested...", 'info');
});

// User requested manual only: "if the user clicks to start scan not automatically"
// So we DO NOT call requestScan() here anymore.

const issueNavigator = document.getElementById('issue-navigator');
const issueDetail = document.getElementById('issue-detail');
const navCount = document.getElementById('nav-count');
const prevIssue = document.getElementById('prevIssue');
const nextIssue = document.getElementById('nextIssue');

let issueList = [];
let currentIssueIndex = 0;

function updateNavigator() {
    if (issueList.length === 0) {
        issueNavigator.style.display = 'none';
        return;
    }
    issueNavigator.style.display = 'block';
    const issue = issueList[currentIssueIndex];
    navCount.textContent = `${currentIssueIndex + 1} of ${issueList.length}`;
    issueDetail.innerHTML = `
        <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
            <span style="background: var(--danger); color: white; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 800; text-transform: uppercase;">${issue.tag}</span>
            <span style="font-weight: 700; color: white;">${issue.id}</span>
        </div>
        <div style="font-size: 12px; opacity: 0.9;">${issue.help}</div>
    `;
    
    // Auto-focus on navigator change
    focusCurrentIssue();
}

async function focusCurrentIssue() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && issueList[currentIssueIndex]) {
        chrome.tabs.sendMessage(tab.id, { 
            type: "FOCUS_ISSUE", 
            selector: issueList[currentIssueIndex].selector 
        });
    }
}

prevIssue.addEventListener('click', () => {
    if (issueList.length === 0) return;
    currentIssueIndex = (currentIssueIndex - 1 + issueList.length) % issueList.length;
    updateNavigator();
});

nextIssue.addEventListener('click', () => {
    if (issueList.length === 0) return;
    currentIssueIndex = (currentIssueIndex + 1) % issueList.length;
    updateNavigator();
});

chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'SCAN_RESULTS') {
        violationCount.textContent = message.violations;
        healedCount.textContent = message.healed; 
        
        // Populate Issue List for Navigator
        if (message.details_flat) {
            issueList = message.details_flat;
            currentIssueIndex = 0;
            updateNavigator();
        }

        if (message.details && message.details.length > 0) {
            addLog(`Scan complete. Found ${message.violations} issues.`, 'info');
            message.details.forEach(issue => {
                addLog(`Detected: ${issue.id} (${issue.nodes} instances).`, 'error');
                addLog(`Solution: ${issue.help}`, 'info');
            });
        }

        if (message.healed > 0) {
            addLog(`AI successfully healed ${message.healed} elements!`, 'success');
        }
        
        if (message.summary) {
            audioSummary.textContent = message.summary;
        }
    } else if (message.type === 'SCAN_STATUS') {
        addLog(message.status);
    }
});
