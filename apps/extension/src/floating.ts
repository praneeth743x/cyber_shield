// Floating UI Client Logic
const params = new URLSearchParams(window.location.search);
const parentWindowId = parseInt(params.get("parentWindowId") || "0", 10);

const dragHandle = document.getElementById("dragHandle") as HTMLElement;
const statusBadge = document.getElementById("statusBadge") as HTMLElement;
const infoTitle = document.getElementById("infoTitle") as HTMLElement;
const infoSub = document.getElementById("infoSub") as HTMLElement;
const btnToggleMinimize = document.getElementById("btnToggleMinimize") as HTMLButtonElement;
const btnDetails = document.getElementById("btnDetails") as HTMLButtonElement;
const btnReport = document.getElementById("btnReport") as HTMLButtonElement;
const detailsModal = document.getElementById("detailsModal") as HTMLElement;
const btnCloseDetails = document.getElementById("btnCloseDetails") as HTMLButtonElement;
const modalText = document.getElementById("modalText") as HTMLElement;

let isMinimized = false;
let currentRiskState = "SAFE";
let latestResultData: any = null;

// Dragging State for Extension Floating Window
let isMouseDown = false;
let startX = 0;
let startY = 0;

dragHandle.addEventListener("mousedown", (e) => {
  if ((e.target as HTMLElement).closest("button")) return;
  isMouseDown = true;
  startX = e.screenX;
  startY = e.screenY;
});

window.addEventListener("mousemove", (e) => {
  if (!isMouseDown) return;
  const deltaX = e.screenX - startX;
  const deltaY = e.screenY - startY;
  startX = e.screenX;
  startY = e.screenY;

  chrome.runtime.sendMessage({
    type: "MOVE_FLOATING_WINDOW",
    parentWindowId,
    deltaX,
    deltaY
  });
});

window.addEventListener("mouseup", () => {
  isMouseDown = false;
});

// Toggle Minimize
btnToggleMinimize.addEventListener("click", () => {
  isMinimized = !isMinimized;
  document.body.classList.toggle("minimized", isMinimized);
  btnToggleMinimize.textContent = isMinimized ? "□" : "_";

  chrome.runtime.sendMessage({
    type: "TOGGLE_MINIMIZE_FLOATING_WINDOW",
    parentWindowId,
    minimized: isMinimized
  });
});

// Open Details Drawer
btnDetails.addEventListener("click", () => {
  detailsModal.classList.add("active");
});
btnCloseDetails.addEventListener("click", () => {
  detailsModal.classList.remove("active");
});

// Report Threat
btnReport.addEventListener("click", () => {
  chrome.runtime.sendMessage({
    type: "TRIGGER_REPORT_FROM_UI",
    parentWindowId
  });
});

// Listen for updates from Service Worker
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "UPDATE_FLOATING_UI") {
    if (message.targetParentWindowId && message.targetParentWindowId !== parentWindowId) {
      return;
    }
    updateState(message.payload);
  }
});

function updateState(payload: any) {
  if (!payload) return;

  const { riskState, result, url, domain, customTitle, customSub, customBarClass } = payload;
  currentRiskState = riskState || "SAFE";
  latestResultData = result;

  // Update Badge
  statusBadge.className = "status-badge";
  if (currentRiskState === "SAFE") {
    statusBadge.classList.add("badge-safe");
    statusBadge.textContent = "SAFE";
    btnReport.style.display = "none";
  } else if (currentRiskState === "WARNING" || currentRiskState === "SUSPICIOUS") {
    statusBadge.classList.add("badge-warning");
    statusBadge.textContent = "WARNING";
    btnReport.style.display = "inline-flex";
  } else if (currentRiskState === "ANALYSIS_UNAVAILABLE") {
    statusBadge.classList.add("badge-neutral");
    statusBadge.textContent = "UNAVAILABLE";
    btnReport.style.display = "none";
  } else {
    statusBadge.classList.add("badge-danger");
    statusBadge.textContent = "THREAT DETECTED";
    btnReport.style.display = "inline-flex";
  }

  // Update Titles
  if (customTitle) {
    infoTitle.textContent = customTitle;
  } else if (currentRiskState === "SAFE") {
    infoTitle.textContent = `Safe Site Verified: ${domain || "Unknown Domain"}`;
  } else if (currentRiskState === "WARNING") {
    infoTitle.textContent = `⚠️ Caution Advised on ${domain || "Current Page"}`;
  } else {
    infoTitle.textContent = `⛔ Threat Intercepted: ${domain || "Current Page"}`;
  }

  if (customSub) {
    infoSub.textContent = customSub;
  } else if (result?.signals && result.signals.length > 0) {
    infoSub.textContent = result.signals[0].description || "Security signals identified.";
  } else {
    infoSub.textContent = `Monitoring active for: ${url || "tab"}`;
  }

  // Update Details Text
  if (result) {
    let text = `Domain: ${domain || "N/A"}\nURL: ${url || "N/A"}\nRisk State: ${currentRiskState}\n`;
    if (result.category) text += `Category: ${result.category}\n`;
    if (result.confidence) text += `Confidence: ${Math.round(result.confidence * 100)}%\n`;
    if (result.signals && result.signals.length > 0) {
      text += `\nSignals Identified:\n` + result.signals.map((s: any) => `- ${s.description}`).join("\n");
    }
    modalText.textContent = text;
  } else {
    modalText.textContent = `Domain: ${domain || "N/A"}\nURL: ${url || "N/A"}\nState: ${currentRiskState}\nNo active threat signals.`;
  }
}

// Request initial state from Service Worker on load
chrome.runtime.sendMessage({
  type: "FLOATING_WINDOW_LOADED",
  parentWindowId
});
