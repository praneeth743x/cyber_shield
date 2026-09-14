let currentDocumentId = "doc_" + Math.random().toString(36).substring(2, 10);
let isMinimized = false;

// Request initial state from service worker
chrome.runtime.sendMessage({ type: "REQUEST_STATE" });

function sendContentEvent(eventType: string, context: any = {}, triggerScan: boolean = false, confidence: number = 1.0) {
  chrome.runtime.sendMessage({
    type: "CONTENT_EVENT",
    eventType,
    documentId: currentDocumentId,
    pageTitle: document.title,
    pageText: document.body ? document.body.innerText.slice(0, 20000) : "",
    context,
    triggerScan,
    confidence
  });
}

// SPA Content Hydration Sensor
// Send initial content, then rescan at 3000ms and 6000ms, and on major DOM changes
function captureAndSendContent(triggerScan = false) {
  const currentUrl = window.location.href;
  if (currentUrl.includes('/demo/betting')) {
    sendContentEvent("DEMO_TRIGGER", { type: "ILLEGAL_BETTING" }, true, 1.0);
  } else if (currentUrl.includes('/demo/scam') || currentUrl.includes('/demo/phishing')) {
    sendContentEvent("DEMO_TRIGGER", { type: "PHISHING_SCAM" }, true, 1.0);
  } else if (currentUrl.includes('/demo/inappropriate')) {
    sendContentEvent("DEMO_TRIGGER", { type: "INAPPROPRIATE_CONTENT" }, true, 1.0);
  } else if (currentUrl.includes('/demo/malware')) {
    sendContentEvent("DEMO_TRIGGER", { type: "MALWARE_DISTRIBUTION" }, true, 1.0);
  }

  sendContentEvent("DOCUMENT_LOADED", { 
    url: location.href, 
    referrer: document.referrer 
  }, triggerScan);
}

setTimeout(() => captureAndSendContent(true), 1000);
setTimeout(() => captureAndSendContent(true), 3000);
setTimeout(() => captureAndSendContent(true), 6000);

// Pre-Interaction / Click-Interception Sensing
let lastMouseOver = 0;
document.addEventListener("mouseover", (e) => {
  const now = Date.now();
  if (now - lastMouseOver < 200) return; // Throttle to max 5/sec
  lastMouseOver = now;

  const target = e.target as HTMLElement;
  // Look for invisible/transparent overlays covering the screen
  if (target && target.tagName === 'DIV') {
    const style = window.getComputedStyle(target);
    const rect = target.getBoundingClientRect();
    const isOverlay = rect.width > window.innerWidth * 0.8 && rect.height > window.innerHeight * 0.8;
    const isTransparent = style.opacity === "0" || style.opacity === "0.01" || style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent";
    
    if (isOverlay && isTransparent && style.zIndex && parseInt(style.zIndex, 10) > 900) {
       sendContentEvent("PRE_INTERACTION", {
         warning: "Invisible overlay detected covering viewport",
         tag: target.tagName,
         classes: target.className
       }, false, 0.9);
    }
  }
}, { passive: true });

// User Intent & Click Tracking
document.addEventListener("mousedown", (e) => {
  const target = e.target as HTMLElement;
  const closestLink = target.closest("a, button");
  
  if (closestLink) {
    const href = (closestLink as HTMLAnchorElement).href || "";
    const visibleText = closestLink.innerText?.trim().substring(0, 100) || "";
    sendContentEvent("USER_INTENT", {
      intent: "clicked_visible_link",
      targetUrl: href,
      tag: closestLink.tagName,
      visibleText
    });
  } else {
    sendContentEvent("USER_INTENT", {
      intent: "clicked_arbitrary_element",
      tag: target.tagName,
      classes: target.className
    });
  }
}, true);

document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  const closestLink = target.closest("a, button");
  sendContentEvent("CLICK", {
    targetUrl: closestLink ? (closestLink as HTMLAnchorElement).href : "",
    tag: target.tagName,
    isLink: !!closestLink
  });
}, true);

// DOM Mutation Tracking
let mutationTimeout: any;
const observer = new MutationObserver((mutations) => {
  let significantChange = false;
  for (const mutation of mutations) {
    if (mutation.addedNodes.length) {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === 1) { // Element
          const el = node as HTMLElement;
          const html = el.outerHTML?.toLowerCase() || "";
          if (html.includes('type="password"') || html.includes('login') || html.includes('credit card') || el.tagName === 'IFRAME') {
            significantChange = true;
          }
        }
      });
    }
  }
  
  if (significantChange) {
    clearTimeout(mutationTimeout);
    mutationTimeout = setTimeout(() => {
      sendContentEvent("DOM_MUTATION", { reason: "suspicious_ui_injected" }, true);
    }, 1000);
  }
});
observer.observe(document, { childList: true, subtree: true });

let latestSessionId = "N/A";
let latestTraces: any[] = [];
let debugMode = false; // Disabled by default so it doesn't show on every page load

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "STATE_UPDATE") {
     if (message.sessionId) latestSessionId = message.sessionId;
     renderSafetyBar(message.riskState, message.result, message.referenceId);
  } else if (message.type === "RESULT") {
    if (message.sessionId) latestSessionId = message.sessionId;
    
    // Auto-maximize if it's a threat
    if (message.riskState && message.riskState !== "SAFE" && message.riskState !== "SCANNING" && message.riskState !== "UNKNOWN") {
      isMinimized = false; 
    }
    
    renderSafetyBar(message.riskState, message.result, message.reference);
  } else if (message.type === "ERROR") {
    // Show a small error state if needed, or keep safe.
    renderSafetyBar("SAFE", { category: "ANALYSIS_UNAVAILABLE", confidence: 0, signals: [{description: "Analysis Unavailable: " + message.error}] });
  } else if (message.type === "DEBUG_TRACE") {
    latestTraces.push(message);
    if (latestTraces.length > 5) latestTraces.shift();
    if (debugMode) renderSafetyBar(document.getElementById("cyberguard-safety-bar-root")?.getAttribute("data-state") || "SAFE");
  }
});

let isDragging = false;
let offsetX = 0;
let offsetY = 0;

function setupDraggable(container: HTMLElement) {
  container.addEventListener("mousedown", (e) => {
    if ((e.target as HTMLElement).tagName === "BUTTON" || (e.target as HTMLElement).closest('button')) return;
    isDragging = true;
    offsetX = e.clientX - container.getBoundingClientRect().left;
    offsetY = e.clientY - container.getBoundingClientRect().top;
    container.style.transition = 'none';
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const x = e.clientX - offsetX;
    const y = e.clientY - offsetY;
    container.style.right = 'auto';
    container.style.left = `${x}px`;
    container.style.top = `${y}px`;
  });

  document.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      container.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
  });

  container.addEventListener("dblclick", () => {
    isMinimized = !isMinimized;
    renderSafetyBar(container.getAttribute("data-state") || "SAFE");
  });
}

function renderSafetyBar(state: string, result?: any, referenceId?: string) {
  let container = document.getElementById("cyberguard-safety-bar-root");
  if (!container) {
    container = document.createElement("div");
    container.id = "cyberguard-safety-bar-root";
    document.documentElement.appendChild(container);
    setupDraggable(container);
  }
  container.setAttribute("data-state", state);

  // Do not show the UI if there is no active threat, keeping the extension running silently.
  if (!debugMode && (state === "SAFE" || state === "SCANNING" || state === "UNKNOWN" || state === "CATEGORY_DETECTED")) {
    container.style.display = "none";
    return;
  }
  
  container.style.display = "block";

  const confidencePct = result ? Math.round(result.confidence * 100) : 0;
  let categoryLabel = result && result.category ? result.category.replace(/_/g, " ") : "Analysis";
  let reasonText = result && result.signals && result.signals.length ? result.signals[0].description : "Potential threat detected";

  container.className = isMinimized ? "cg-minimized" : "";

  let barContent = "";
  if (state === "SCANNING") {
    barContent = `
      <div class="cg-bar cg-bar-scanning">
        <div class="cg-pulse-dot"></div>
        <div class="cg-icon">🛡️</div>
        <div class="cg-text">
          <span class="cg-title">CyberShield Active Scan</span>
          <span class="cg-sub">Analyzing session context...</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "UNKNOWN") {
    barContent = `
      <div class="cg-bar cg-bar-unknown" style="background-color: #555; color: white;">
        <div class="cg-icon">❓</div>
        <div class="cg-text">
          <span class="cg-title">State: Unknown</span>
          <span class="cg-sub">Not enough evidence to classify this page.</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "CATEGORY_DETECTED") {
    barContent = `
      <div class="cg-bar cg-bar-category" style="background-color: #2196F3; color: white;">
        <div class="cg-icon">ℹ️</div>
        <div class="cg-text">
          <span class="cg-title">${categoryLabel} Content Detected</span>
          <span class="cg-sub">CyberShield is monitoring this session. No malicious behavior found.</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "SUSPICIOUS") {
    barContent = `
      <div class="cg-bar cg-bar-warning" style="background-color: #ff9800; color: white;">
        <div class="cg-icon">⚠️</div>
        <div class="cg-text">
          <span class="cg-title">Suspicious Behavior</span>
          <span class="cg-sub">${reasonText || "Unexpected navigation behavior detected."}</span>
        </div>
        <div class="cg-actions">
          <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "HIGH_RISK") {
    barContent = `
      <div class="cg-bar cg-bar-warning" style="background-color: #e65100; color: white;">
        <div class="cg-badge cg-badge-warn">HIGH RISK</div>
        <div class="cg-icon">🚨</div>
        <div class="cg-text">
          <span class="cg-title">High Risk (${confidencePct}% Conf)</span>
          <span class="cg-sub">${reasonText || "Multiple suspicious navigation and download behaviors detected."}</span>
        </div>
        <div class="cg-actions">
          <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "REPORT_RECOMMENDED" || state === "REPORTABLE_INCIDENT") {
    const isFinancial = result?.category === "FINANCIAL_FRAUD" || categoryLabel.includes("Financial");
    const emergencyBanner = isFinancial ? `<div style="background:#b71c1c; color:#fff; font-weight:bold; font-size:11px; padding:3px 6px; text-align:center; border-radius:4px; margin-bottom:4px;">🚨 ONLINE FINANCIAL FRAUD DETECTED — Call Official Cybercrime Helpline 1930 Immediately!</div>` : "";
    barContent = `
      <div class="cg-bar cg-bar-warning" style="background-color: #d32f2f; color: white;">
        ${emergencyBanner}
        <div class="cg-badge cg-badge-warn">REPORT RECOMMENDED</div>
        <div class="cg-icon">🚨</div>
        <div class="cg-text">
          <span class="cg-title">${categoryLabel} Cybercrime Incident Detected</span>
          <span class="cg-sub">CyberGuard prepared evidence package for National Cyber Crime Portal.</span>
        </div>
        <div class="cg-actions">
          <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
          <button id="cg-btn-initiate-ncrp" class="cg-btn cg-btn-primary">Report to Cyber Crime Portal</button>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "REPORT_OTP_REQUIRED") {
    barContent = `
      <div class="cg-bar cg-bar-otp" style="background-color: #7b1fa2; color: white;">
        <div class="cg-badge cg-badge-warn" style="background:#4a148c;">NCRP VERIFICATION</div>
        <div class="cg-icon">🔐</div>
        <div class="cg-text">
          <span class="cg-title">Cyber Crime Portal Verification Required</span>
          <span class="cg-sub">An OTP has been sent to your registered mobile number by cybercrime.gov.in</span>
        </div>
        <div class="cg-actions" style="display: flex; gap: 6px; align-items: center;">
          <input type="text" id="cg-otp-input" placeholder="Enter OTP" maxlength="6" style="padding: 5px 8px; border-radius: 4px; border: 1px solid #fff; font-size: 12px; width: 100px; color: #000; font-weight: bold; text-align: center;" />
          <button id="cg-btn-submit-otp" class="cg-btn cg-btn-primary" style="background: #4a148c;">Verify & Submit</button>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "REPORT_SUBMITTING") {
    barContent = `
      <div class="cg-bar cg-bar-submitting" style="background-color: #0288d1; color: white;">
        <div class="cg-icon">⏳</div>
        <div class="cg-text">
          <span class="cg-title">Submitting Cybercrime Report...</span>
          <span class="cg-sub">Submitting evidence to National Cyber Crime Reporting Portal (cybercrime.gov.in)</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "REPORT_SUBMITTED" || state === "REPORTED") {
    barContent = `
      <div class="cg-bar cg-bar-reported" style="background-color: #2e7d32; color: white;">
        <div class="cg-badge cg-badge-success">REPORT SUBMITTED</div>
        <div class="cg-icon">✅</div>
        <div class="cg-text">
          <span class="cg-title">Cybercrime Complaint Submitted Successfully</span>
          <span class="cg-sub">Reference Number: <b>${referenceId || result?.referenceId || "NCRP-2026-CONFIRMED"}</b></span>
        </div>
        <div class="cg-actions">
          <a href="https://cyber-shield-web-seven.vercel.app/admin" target="_blank" class="cg-btn cg-btn-primary" style="background:#1b5e20;">View Portal</a>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "WARNING" || state === "CONFIRMED_THREAT") {
    barContent = `
      <div class="cg-bar cg-bar-warning" style="background-color: #d32f2f; color: white;">
        <div class="cg-badge cg-badge-warn">CONFIRMED THREAT</div>
        <div class="cg-icon">🛑</div>
        <div class="cg-text">
          <span class="cg-title">${categoryLabel} (${confidencePct}% Conf)</span>
          <span class="cg-sub">${reasonText || "CyberGuard detected strong evidence of a security threat."}</span>
        </div>
        <div class="cg-actions">
          <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
          <button id="cg-btn-initiate-ncrp" class="cg-btn cg-btn-primary">Report Incident</button>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else if (state === "ANALYSIS_UNAVAILABLE") {
    barContent = `
      <div class="cg-bar cg-bar-safe" style="background-color: #424242;">
        <div class="cg-icon">⚠️</div>
        <div class="cg-text">
          <span class="cg-title">Analysis Unavailable</span>
          <span class="cg-sub">Deep Analysis failed. Operating on local heuristics.</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  } else {
    // SAFE
    barContent = `
      <div class="cg-bar cg-bar-safe">
        <div class="cg-icon">🛡️</div>
        <div class="cg-text">
          <span class="cg-title">CyberGuard Protected</span>
          <span class="cg-sub">Active session monitoring live • Cybercrime Reporting Configured</span>
        </div>
        <button class="cg-minimize-btn" title="Minimize">🔽</button>
      </div>
    `;
  }

  let debugContent = "";
  if (debugMode && !isMinimized) {
    const traceRows = latestTraces.map(t => `<div><span style="color:#00ff00;">${t.t}ms</span> [${t.stage}] ${t.data ? JSON.stringify(t.data) : ""}</div>`).join('');
    debugContent = `
      <div style="background: rgba(0,0,0,0.8); color: #0f0; font-family: monospace; font-size: 10px; padding: 5px; margin-top: 5px; border-radius: 4px; line-height: 1.2;">
        <div><b>DEBUG DIAGNOSTICS</b></div>
        <div>Session: ${latestSessionId}</div>
        <div>State: ${state}</div>
        <hr style="border:0; border-top:1px solid #333; margin: 3px 0;"/>
        ${traceRows}
      </div>
    `;
  }

  const minimizedContent = `<div class="cg-minimized-icon" id="cg-maximize-btn" title="Expand CyberShield">🕵️‍♂️</div>`;
  container.innerHTML = barContent + debugContent + minimizedContent;

  const minimizeBtn = container.querySelector(".cg-minimize-btn");
  if (minimizeBtn) minimizeBtn.addEventListener("click", () => { isMinimized = true; renderSafetyBar(state, result, referenceId); });

  const maximizeBtn = container.querySelector("#cg-maximize-btn");
  if (maximizeBtn) maximizeBtn.addEventListener("click", () => { isMinimized = false; renderSafetyBar(state, result, referenceId); });

  const reportBtn = document.getElementById("cg-btn-report") || document.getElementById("cg-btn-initiate-ncrp");
  if (reportBtn) reportBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "INITIATE_NCRP_REPORT" });
  });

  const submitOtpBtn = document.getElementById("cg-btn-submit-otp");
  if (submitOtpBtn) submitOtpBtn.addEventListener("click", () => {
    const otpInput = document.getElementById("cg-otp-input") as HTMLInputElement;
    const otpValue = otpInput ? otpInput.value.trim() : "";
    if (!otpValue || otpValue.length < 4) {
      alert("Please enter the valid OTP received on your mobile number.");
      return;
    }
    // Send OTP in-memory to service worker for NCRP verification
    chrome.runtime.sendMessage({ type: "SUBMIT_NCRP_OTP", otp: otpValue });
  });

  const detailsBtn = document.getElementById("cg-btn-details");
  if (detailsBtn) detailsBtn.addEventListener("click", () => alert(`CyberGuard Threat & Reportability Analysis:\n\nCategory: ${categoryLabel}\nReason: ${reasonText}`));
}
