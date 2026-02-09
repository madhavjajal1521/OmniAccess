const audioSummary = document.getElementById("audioSummary");
const logs = document.getElementById("logs");
const violationCount = document.getElementById("violationCount");
const healedCount = document.getElementById("healedCount");

let totalHealed = 0;

function addLog(msg, type = "info") {
  const entry = document.createElement("div");
  entry.className = "log-entry";

  let color = "var(--text-main)";
  if (type === "error") color = "var(--danger)";
  if (type === "success") color = "var(--accent)";

  entry.innerHTML = `
        <span class="log-time">${new Date().toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" })}</span>
        <span class="log-msg" style="color: ${color}">${msg}</span>
    `;

  logs.prepend(entry); // Newest at top
  logs.scrollTop = 0;
}

addLog("OmniAccess System Initialized", "success");

const voiceToggle = document.getElementById("voiceToggle");
const refreshBtn = document.getElementById("refreshBtn");
const rescanBtn = document.getElementById("rescanBtn");

// Load preference
chrome.storage.local.get(["voiceEnabled"], (result) => {
  voiceToggle.checked = result.voiceEnabled !== false; // Default true
});

voiceToggle.addEventListener("change", async () => {
  const isEnabled = voiceToggle.checked;
  await chrome.storage.local.set({ voiceEnabled: isEnabled });

  if (isEnabled) {
    addLog("🔊 Audio enabled for future scans", "success");
  } else {
    addLog("🔇 Audio disabled for future scans", "info");
  }
});

// Stop Speech button - immediately stops ALL ongoing speech
const stopSpeechBtn = document.getElementById("stopSpeechBtn");
stopSpeechBtn.addEventListener("click", async () => {
  // Stop speech in sidepanel context
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }

  // Stop speech in content script context (where it's actually playing)
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (tab) {
      chrome.tabs.sendMessage(tab.id, { type: "STOP_SPEECH" });
    }
  } catch (e) {}

  addLog("🔇 All speech stopped", "info");
});

// Refresh button - COMPLETE RESET (wipes all data and memory)
refreshBtn.addEventListener("click", async () => {
  addLog("🔄 Refreshing extension - wiping all data...", "info");

  // Clear ALL stored data (fixes, preferences, everything)
  await chrome.storage.local.clear();

  // Reset UI to initial state
  violationCount.textContent = "-";
  healedCount.textContent = "-";
  audioSummary.textContent = "Analyzing your digital environment...";
  logs.innerHTML = "";
  issueList = [];
  currentIssueIndex = 0;
  if (issueNavigator) {
    issueNavigator.style.display = "none";
  }

  addLog("Extension reset complete. All history wiped.", "success");

  // Reload the sidepanel to fresh state
  setTimeout(() => {
    location.reload();
  }, 500);
});

// Re-scan button - PRESERVES HISTORY (just re-scans, keeps memory)
async function requestScan() {
  try {
    // Clear ONLY UI elements, but DON'T reset stats yet (wait for scan results)
    audioSummary.textContent = "Scanning in progress...";
    issueList = [];
    currentIssueIndex = 0;
    if (issueNavigator) {
      issueNavigator.style.display = "none";
    }

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs && tabs[0] && tabs[0].url && tabs[0].url.startsWith("http")) {
      chrome.tabs.sendMessage(tabs[0].id, { type: "TRIGGER_SCAN" });
      addLog("🔍 Re-scanning page (history preserved)...", "info");
    } else {
      addLog("Navigate to a webpage to scan.", "error");
    }
  } catch (e) {
    addLog(`Scan Trigger Failed: ${e.message}`, "error");
  }
}

rescanBtn.addEventListener("click", () => {
  requestScan();
});

// Auto-trigger initial scan on dashboard launch
setTimeout(() => {
  addLog("🚀 Initializing first scan...", "info");
  requestScan();
}, 2000); // Wait 2 seconds for content script to load

const issueNavigator = document.getElementById("issue-navigator");
const issueDetail = document.getElementById("issue-detail");
const navCount = document.getElementById("nav-count");
const prevIssue = document.getElementById("prevIssue");
const nextIssue = document.getElementById("nextIssue");

let issueList = [];
let currentIssueIndex = 0;

function updateNavigator() {
  if (issueList.length === 0) {
    issueNavigator.style.display = "none";
    return;
  }
  issueNavigator.style.display = "block";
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
      selector: issueList[currentIssueIndex].selector,
    });
  }
}

prevIssue.addEventListener("click", () => {
  if (issueList.length === 0) return;
  currentIssueIndex =
    (currentIssueIndex - 1 + issueList.length) % issueList.length;
  updateNavigator();
});

nextIssue.addEventListener("click", () => {
  if (issueList.length === 0) return;
  currentIssueIndex = (currentIssueIndex + 1) % issueList.length;
  updateNavigator();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "SCAN_RESULTS") {
    violationCount.textContent = message.violations;
    healedCount.textContent = message.healed;

    // Populate Issue List for Navigator
    if (message.details_flat) {
      issueList = message.details_flat;
      currentIssueIndex = 0;
      updateNavigator();
    }

    if (message.details && message.details.length > 0) {
      addLog(`Scan complete. Found ${message.violations} issues.`, "info");
      message.details.forEach((issue) => {
        addLog(`Detected: ${issue.id} (${issue.nodes} instances).`, "error");
        addLog(`Solution: ${issue.help}`, "info");
      });
    }

    if (message.healed > 0) {
      addLog(`AI successfully healed ${message.healed} elements!`, "success");
    }

    if (message.summary) {
      audioSummary.textContent = message.summary;
    }
  } else if (message.type === "SCAN_STATUS") {
    addLog(message.status);
  }
});

// Detect tab switch or navigation — stop previous scan and reset to original state
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.active) {
    chrome.windows.getCurrent((window) => {
      if (window.id === tab.windowId) {
        resetToOriginalState(tab);
      }
    });
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (chrome.runtime.lastError) return;
    resetToOriginalState(tab);
  });
});

function resetToOriginalState(tab) {
  // Stop any ongoing speech
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }

  // Tell the previous/current content script to stop speech
  if (tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { type: "STOP_SPEECH" }).catch(() => {});
  }

  // Reset UI to initial state
  violationCount.textContent = "-";
  healedCount.textContent = "-";
  audioSummary.textContent = "Analyzing your digital environment...";
  issueList = [];
  currentIssueIndex = 0;
  if (issueNavigator) {
    issueNavigator.style.display = "none";
  }

  if (tab && tab.url && tab.url.startsWith("http")) {
    addLog(`Switched to ${new URL(tab.url).hostname} — scan stopped & reset`, "info");
    addLog("Click RE-SCAN PAGE to scan this page.", "info");
  } else {
    addLog("Tab changed — ready for manual scan.", "info");
  }
}
