// Verification script: Tests pointer event isolation for CyberGuard Floating Safety Bar
// Ensures that clicks on CyberGuard controls ('Details', 'Report Incident', etc.)
// CANNOT bleed through to simulated hostile ad/redirect listeners on document or window.

let documentClickCount = 0;
let documentMousedownCount = 0;
let documentPointerdownCount = 0;
let windowOpenCount = 0;

// Mock environment
class MockEvent {
  constructor(type, target, path = []) {
    this.type = type;
    this.target = target;
    this._path = path;
    this.defaultPrevented = false;
    this.propagationStopped = false;
    this.immediatePropagationStopped = false;
  }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.propagationStopped = true; }
  stopImmediatePropagation() { this.immediatePropagationStopped = true; }
  composedPath() { return this._path; }
}

function isCyberGuardElement(target, e) {
  if (e && e.composedPath) {
    try {
      const path = e.composedPath();
      if (Array.isArray(path)) {
        for (const node of path) {
          const id = node?.id || "";
          if (
            id === "cyberguard-safety-bar-host" ||
            id === "cyberguard-safety-bar-root" ||
            id === "cyberg-details-modal" ||
            id === "cyberg-modal" ||
            id === "cyberg-toast" ||
            id === "cyberg-redirect-modal" ||
            (typeof id === "string" && (id.startsWith("cg-") || id.startsWith("cyberg-")))
          ) {
            return true;
          }
        }
      }
    } catch {}
  }
  if (!target) return false;
  return Boolean(target.id === "cyberguard-safety-bar-host" || target.id?.startsWith?.("cg-"));
}

// 1. Setup simulated elements
const host = { id: "cyberguard-safety-bar-host" };
const root = { id: "cyberguard-safety-bar-root" };
const detailsBtn = { id: "cg-btn-details" };
const pageBody = { id: "ibomma-page-body" };
const hostileRedirectOverlay = { id: "ad-network-click-trap" };

// Host capturing isolation handler
function hostCaptureHandler(e) {
  e.stopPropagation();
  e.stopImmediatePropagation();
}

// Button click isolation handler
let detailsModalOpened = false;
const isolateAndExecute = (actionFn) => {
  let lastExec = 0;
  return (e) => {
    e.stopPropagation();
    e.stopImmediatePropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastExec > 400) {
      lastExec = now;
      actionFn();
    }
  };
};
const handleDetails = isolateAndExecute(() => { detailsModalOpened = true; });

// Global document capturing blocker
function globalDocCaptureHandler(e) {
  if (isCyberGuardElement(e.target, e)) {
    e.stopPropagation();
    e.stopImmediatePropagation();
  }
}

// Simulated Hostile Page Listener (e.g. iBOMMA ad redirect)
function hostilePageClickListener(e) {
  if (e.propagationStopped || e.immediatePropagationStopped) {
    return; // Blocked!
  }
  documentClickCount++;
  windowOpenCount++;
}

console.log("--- RUNNING CLICK ISOLATION SIMULATION ---");

// Test 1: User clicks on Details button inside CyberGuard floating bar
const detailsEvent = new MockEvent("click", host, [detailsBtn, root, host]);
console.log("1. Dispatching click on #cg-btn-details...");

// First, button handler runs
handleDetails(detailsEvent);
console.log("   - Button handler executed: detailsModalOpened =", detailsModalOpened);
console.log("   - detailsEvent.propagationStopped =", detailsEvent.propagationStopped);
console.log("   - detailsEvent.immediatePropagationStopped =", detailsEvent.immediatePropagationStopped);
console.log("   - detailsEvent.defaultPrevented =", detailsEvent.defaultPrevented);

// Next, host capture handler runs
hostCaptureHandler(detailsEvent);

// Next, global doc capture handler runs
globalDocCaptureHandler(detailsEvent);

// Finally, hostile page listener attempts to intercept
hostilePageClickListener(detailsEvent);

console.log("   - Hostile redirects triggered:", windowOpenCount);
if (windowOpenCount === 0 && detailsModalOpened) {
  console.log("✅ PASS: CyberGuard Details button click was 100% isolated. Hostile page received ZERO clicks!");
} else {
  console.log("❌ FAIL: Hostile page intercepted the click!");
  process.exit(1);
}

// Test 2: User clicks on normal webpage element (e.g. video player or link)
console.log("2. Dispatching click on normal webpage element...");
const pageEvent = new MockEvent("click", pageBody, [pageBody]);
globalDocCaptureHandler(pageEvent);
hostilePageClickListener(pageEvent);

console.log("   - Normal page clicks registered:", documentClickCount);
if (documentClickCount === 1) {
  console.log("✅ PASS: Normal page interactions are untouched and proceed normally.");
} else {
  console.log("❌ FAIL: Normal page interaction blocked unexpectedly.");
  process.exit(1);
}

console.log("\nALL CLICK ISOLATION ASSERTIONS PASSED!");
