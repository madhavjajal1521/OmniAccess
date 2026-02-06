// OmniAccess Content Script
console.warn("🚀 OmniAccess Loaded and Watching URL:", window.location.href);

let model = null;

// Audio Feedback Layer
// Audio Feedback Layer
async function speak(text, cancelPrevious = true) {
  const settings = await chrome.storage.local.get(["voiceEnabled"]);
  if (settings.voiceEnabled === false) return;

  if ("speechSynthesis" in window) {
    if (cancelPrevious) window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  }
}

function sendStatus(status) {
  console.warn("📡 Status:", status);
  try {
    chrome.runtime.sendMessage({ type: "SCAN_STATUS", status: status });
  } catch (e) {
    // Extension context invalidated?
  }
}

async function initAI() {
  if (model) return;

  console.warn("🧠 OmniAccess: Preparing Modular AI...");

  // In modular TFJS, 'tf' is the core.
  // We need to ensure the CPU backend is registered.
  if (typeof tf === "undefined" || typeof cocoSsd === "undefined") {
    console.error("❌ Core AI scripts not injected correctly.");
    sendStatus("AI Libraries missing.");
    return;
  }

  try {
    // Modular TFJS requires explicit backend setting
    // We use CPU as it is the most CSP-compatible (no eval)
    await tf.setBackend("cpu");
    console.warn("⚙️ CSP-Safe CPU Backend Active.");

    // Wait for initialize
    if (tf.ready) {
      await tf.ready();
    }

    model = await cocoSsd.load();
    console.warn("✅ AI Model Ready (Modular).");
  } catch (e) {
    console.error("❌ AI Initialization Failed:", e);
    sendStatus("AI Load Failed.");
    throw e;
  }
}

function highlightViolation(el, violation) {
  if (!el) return;
  try {
    const existing = el.parentElement.querySelectorAll(".omniaccess-badge");
    existing.forEach((b) => b.remove());

    const tagName = el.tagName.toLowerCase();
    el.style.border = "3px solid #EF4444";
    const badge = document.createElement("div");
    badge.className = "omniaccess-badge needs-fix";
    badge.textContent = `<${tagName}> Needs Fix`;

    const solution = violation.help || "Refer to WCAG guidelines.";
    badge.title = `Tag: <${tagName}>\nIssue: ${violation.description}\n\nPreferred Solution: ${solution}`;

    badge.style.cssText = `
            position: absolute;
            top: -10px;
            left: -5px;
            background: #EF4444;
            color: white;
            padding: 4px 8px;
            font-size: 11px;
            font-weight: bold;
            border-radius: 6px;
            z-index: 10000;
            pointer-events: none;
            box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4);
            border: 2px solid white;
            display: flex;
            align-items: center;
            gap: 4px;
        `;

    const parent = el.parentElement;
    if (parent && getComputedStyle(parent).position === "static") {
      parent.style.position = "relative";
    }
    el.after(badge);
  } catch (e) {
    console.warn("Violation badge injection failed:", e);
  }
}

function highlightHealed(el, label) {
  if (!el) return;
  try {
    const existing = el.parentElement.querySelectorAll(".omniaccess-badge");
    existing.forEach((b) => b.remove());

    const tagName = el.tagName.toLowerCase();
    el.style.border = "3px solid #10B981";
    const badge = document.createElement("div");
    badge.className = "omniaccess-badge fixed";
    badge.innerHTML = `✨ <${tagName}> AI Fixed`;
    badge.title = `Applied: ${label}`;
    badge.style.cssText = `
            position: absolute;
            top: -10px;
            left: -5px;
            background: #10B981;
            color: white;
            padding: 4px 8px;
            font-size: 11px;
            font-weight: bold;
            border-radius: 6px;
            z-index: 10001;
            pointer-events: none;
            box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
            border: 2px solid white;
            display: flex;
            align-items: center;
            gap: 4px;
        `;

    const parent = el.parentElement;
    if (parent && getComputedStyle(parent).position === "static") {
      parent.style.position = "relative";
    }
    el.after(badge);
  } catch (e) {
    console.warn("Healed badge injection failed:", e);
  }
}

// Healing Memory - Store fixes in local storage to avoid re-scanning
async function saveFix(url, selector, type, value) {
  const key = `fix_${btoa(url + selector).substring(0, 32)}`;
  try {
    await chrome.storage.local.set({
      [key]: { type, value, timestamp: Date.now() },
    });
  } catch (e) {}
}

async function applyMemory() {
  const data = await chrome.storage.local.get(null);
  const url = window.location.href;
  console.warn("🧠 OmniAccess: Checking memory for this session...");

  let recovered = 0;
  for (const [key, fix] of Object.entries(data)) {
    if (key.startsWith("fix_")) {
      // We search the page for the selector stored in memory
      const selector = atob(key.substring(4)).replace(url, "");
      try {
        const el = document.querySelector(selector);
        if (el) {
          if (fix.type === "image-alt" && !el.alt) {
            el.setAttribute("alt", `[AI Memory: ${fix.value}]`);
            highlightHealed(el, `Recovered: ${fix.value}`);
            recovered++;
          } else if (
            fix.type === "aria-label" &&
            !el.getAttribute("aria-label")
          ) {
            el.setAttribute("aria-label", fix.value);
            highlightHealed(el, `Recovered ARIA: ${fix.value}`);
            recovered++;
          }
        }
      } catch (e) {}
    }
  }
  if (recovered > 0) {
    addLog(`Recovered ${recovered} fixes from memory`, "success");
    speak(
      `Welcome back. I've re-applied ${recovered} accessibility fixes from my memory.`,
    );
  }
}

function addLog(msg, type = "info") {
  // Helper to send to background/sidepanel
  chrome.runtime.sendMessage({ type: "SCAN_STATUS", status: msg });
}

async function healOneImage(img, selector) {
  if (img && !img.alt) {
    try {
      const predictions = await model.detect(img);
      if (predictions.length > 0) {
        const label = predictions[0].class;
        img.setAttribute("alt", `[AI: ${label}]`);
        highlightHealed(img, `Alt text: ${label}`);
        saveFix(window.location.href, selector, "image-alt", label);
        return true;
      }
    } catch (e) {
      console.error("HealOneImg Error:", e);
    }
  }
  return false;
}

async function healOneGeneric(el, selector) {
  try {
    if (el && !el.getAttribute("aria-label")) {
      const context = el.innerText || el.title || "interactive element";
      const session = await window.ai.createTextSession();
      const label = await session.prompt(`Label for: ${context}`);
      const finalLabel = label.trim();
      el.setAttribute("aria-label", finalLabel);
      highlightHealed(el, `ARIA: ${finalLabel}`);
      saveFix(window.location.href, selector, "aria-label", finalLabel);
      return true;
    }
  } catch (e) {}
  return false;
}

// Extract site name from page metadata
const siteName =
  document.title || window.location.hostname || "this digital platform";

async function runScan() {
  if (window.isScanning) return;
  window.isScanning = true;

  try {
    await initAI();
    await speak(`OmniAccess is now scanning ${siteName}. Please wait.`, true);
    sendStatus("Scanning page...");
    const results = await axe.run();

    let healedCount = 0;
    let totalIssues = 0;
    let details_flat = [];

    for (const violation of results.violations) {
      totalIssues += violation.nodes.length;

      // Narrate violation category and solution
      const tagNames = [
        ...new Set(
          violation.nodes.map(
            (n) =>
              document.querySelector(n.target[0])?.tagName.toLowerCase() ||
              "element",
          ),
        ),
      ];
      const tagStr = tagNames.join("s and ");
      await speak(
        `Found ${violation.nodes.length} issues in ${tagStr} elements. ${violation.help}.`,
        false,
      );

      for (const node of violation.nodes) {
        const selector = node.target[0];
        const el = document.querySelector(selector);
        if (!el) continue;

        details_flat.push({
          id: violation.id,
          help: violation.help,
          selector: selector,
          tag: el.tagName.toLowerCase(),
        });

        highlightViolation(el, violation);

        let success = false;
        if (violation.id === "image-alt" && model) {
          success = await healOneImage(el, selector);
        } else if (window.ai && window.ai.createTextSession) {
          success = await healOneGeneric(el, selector);
        }

        if (success) healedCount++;
      }
    }

    // Generate meaningful summary based on results
    let summary;
    if (totalIssues === 0) {
      summary = `Excellent news! ${siteName} is fully accessible. No accessibility issues detected. ${siteName} is in perfect condition.`;
    } else if (healedCount === totalIssues) {
      summary = `Scan complete on ${siteName}. Found ${totalIssues} accessibility issues, and I successfully healed all of them. ${siteName} is now fully accessible.`;
    } else if (healedCount > 0) {
      summary = `Scan finished on ${siteName}. Detected ${totalIssues} accessibility issues. I successfully repaired ${healedCount} elements. ${totalIssues - healedCount} issues require manual attention.`;
    } else {
      summary = `Scan complete on ${siteName}. Found ${totalIssues} accessibility issues that require manual review and correction.`;
    }

    await speak(summary, false);

    chrome.runtime.sendMessage({
      type: "SCAN_RESULTS",
      violations: totalIssues,
      healed: healedCount,
      summary: summary,
      details: results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.length,
        help: v.help,
      })),
      details_flat: details_flat,
    });
    sendStatus("Scan Completed.");
  } catch (err) {
    console.error("Scan Error:", err);
    sendStatus("Scan Error.");
  } finally {
    window.isScanning = false;
  }
}

// Watchers
chrome.runtime.onMessage.addListener((request) => {
  if (request.type === "TRIGGER_SCAN") runScan();

  if (request.type === "STOP_SPEECH") {
    // Stop all ongoing speech immediately
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  if (request.type === "FOCUS_ISSUE") {
    const el = document.querySelector(request.selector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });

      // Temporary highlight effect
      const originalOutline = el.style.outline;
      el.style.outline = "5px solid #FFD700";
      el.style.outlineOffset = "5px";
      setTimeout(() => {
        el.style.outline = originalOutline;
      }, 2000);
    }
  }
});

// Initial Start
setTimeout(() => {
  applyMemory(); // Only apply known fixes instantly
  console.warn(
    "🛡️ OmniAccess: Auto-scan disabled. Waiting for user to click RE-SCAN.",
  );
  sendStatus("Ready for manual scan.");
}, 3000);
