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
    
    // Add double click to toggle minimize
    container.addEventListener("dblclick", (e) => {
      // Don't toggle if clicking a button or input
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      isMinimized = !isMinimized;
      renderSafetyBar(state, result, referenceId);
    });
    
    
    // Add dragging capability
    let isDragging = false;
    let currentX = 0;
    let currentY = 0;
    let initialX = 0;
    let initialY = 0;
    let xOffset = 0;
    let yOffset = 0;

    container.addEventListener("mousedown", (e) => {
      // Don't drag if clicking a button or input
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
      isDragging = true;
      container.style.cursor = 'grabbing';
    });

    window.addEventListener("mouseup", () => {
      if (!isDragging) return;
      initialX = currentX;
      initialY = currentY;
      isDragging = false;
      if (container) container.style.cursor = 'default';
    });

    window.addEventListener("mousemove", (e) => {
      if (isDragging && container) {
        e.preventDefault();
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;
        xOffset = currentX;
        yOffset = currentY;
        container.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }
    });

    document.body.appendChild(container);
  }

  // Set minimized class on root
  if (isMinimized) {
    container.classList.add('cg-minimized');
  } else {
    container.classList.remove('cg-minimized');
  }

  const confidencePct = result && result.confidence ? Math.round(result.confidence * 100) : 0;
  const categoryLabel = result && result.category ? result.category.replace(/_/g, " ") : "THREAT";
  const reasonText = result?.signals?.[0]?.description || "";

  let barContent = "";
  let icon = "🛡️";
  let title = "CyberGuard Protected";
  let sub = "Active session monitoring live";
  let barClass = "cg-bar-safe";
  let actions = "";

  if (state === "REPORT_RECOMMENDED" || state === "REPORTABLE_INCIDENT" || state === "WARNING" || state === "CONFIRMED_THREAT") {
    icon = "🚨";
    title = `${categoryLabel} Detected`;
    sub = reasonText || "Strong evidence of a security threat.";
    barClass = "cg-bar-warning";
    actions = `
      <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
      <button id="cg-btn-initiate-ncrp" class="cg-btn cg-btn-danger">Report Incident</button>
    `;
  } else if (state === "REPORT_OTP_REQUIRED") {
    icon = "🔐";
    title = "Portal Verification";
    sub = "An OTP was sent to your registered number.";
    barClass = "cg-bar-otp";
    actions = `
      <input type="text" id="cg-otp-input" placeholder="OTP" maxlength="6" style="padding:8px 12px; border-radius:8px; border:none; width:70px; text-align:center; font-weight:bold; font-size:14px;" />
      <button id="cg-btn-submit-otp" class="cg-btn cg-btn-primary">Verify</button>
    `;
  } else if (state === "REPORT_SUBMITTING") {
    icon = "⏳";
    title = "Submitting Report...";
    sub = "Securely transmitting evidence to authorities.";
    barClass = "cg-bar-scanning";
  } else if (state === "REPORT_SUBMITTED" || state === "REPORTED") {
    icon = "✅";
    title = "Complaint Submitted";
    sub = `Ref: ${referenceId || "NCRP-2026-CONFIRMED"}`;
    barClass = "cg-bar-reported";
    actions = `<a href="https://cyber-shield-web-seven.vercel.app/admin" target="_blank" class="cg-btn cg-btn-primary">View Portal</a>`;
  } else if (state === "ANALYSIS_UNAVAILABLE") {
    icon = "⚠️";
    title = "Analysis Unavailable";
    sub = "Deep Analysis failed. Operating on local heuristics.";
    barClass = "cg-bar-safe";
  } else if (state === "SCANNING") {
    icon = "🔍";
    title = "AI Scanning in Progress";
    sub = "Analyzing page content and mechanics...";
    barClass = "cg-bar-scanning";
  }

  container.innerHTML = `
    <div class="cg-bar ${barClass}">
      <div class="cg-icon-wrapper">${icon}</div>
      <div class="cg-text">
        <div class="cg-title">${title}</div>
        <div class="cg-sub">${sub}</div>
      </div>
      ${actions ? `<div class="cg-actions">${actions}</div>` : ''}
    </div>
  `;

  // Attach listeners
  const reportBtn = document.getElementById("cg-btn-initiate-ncrp");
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
    chrome.runtime.sendMessage({ type: "SUBMIT_NCRP_OTP", otp: otpValue });
  });

  const detailsBtn = document.getElementById("cg-btn-details");
  if (detailsBtn) detailsBtn.addEventListener("click", () => alert(`CyberGuard Analysis:\n\nCategory: ${categoryLabel}\nReason: ${reasonText}`));
}

