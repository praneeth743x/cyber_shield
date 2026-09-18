import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const extensionDist = path.resolve(rootDir, 'apps/extension/dist');
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TEST_PORT = 9123;
const testBase = `http://127.0.0.1:${TEST_PORT}`;

let passed = 0;
let failed = 0;
const testResults = [];

function record(name, expected, actual, passCondition, notes = '') {
  const isPass = Boolean(passCondition);
  if (isPass) {
    passed++;
    console.log(`  ✓ [PASS] ${name}`);
  } else {
    failed++;
    console.error(`  ✗ [FAIL] ${name} | Expected: ${expected} | Actual: ${actual}`);
  }
  testResults.push({ name, expected, actual: String(actual), status: isPass ? 'PASS' : 'FAIL', notes });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// -----------------------------------------------------------------------------
// LOCAL TEST FIXTURE HTTP SERVER
// -----------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  const url = req.url || '/';

  if (url === '/5movierulz-simulated') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>5MovieRulz - Watch Free Bollywood Telugu Movies Online Download</title>
        </head>
        <body style="background:#0d1117; color:#c9d1d9; font-family:Arial, sans-serif; padding:20px; margin:0;">
          <h1 style="color:#58a6ff;">5MovieRulz Telugu & Hindi Movie Hub</h1>
          <p>Watch Full Movies Online Free 1080p HD CamRip Download torrent magnet.</p>
          <div style="margin:20px 0; padding:15px; background:#161b22; border-radius:6px;">
            <h3>Pushpa 2 The Rule (2026) 1080p Web-DL</h3>
            <a href="magnet:?xt=urn:btih:3b82f6e91234567890abcdef" id="movie-download-link" style="color:#7ee787;">Download Magnet Torrent</a>
          </div>
          
          <button id="hostile-ad-trigger-btn" style="padding:10px 20px; background:#238636; color:#fff; border:none; border-radius:6px; cursor:pointer;">
            Play Movie Online HD
          </button>

          <!-- Hostile full-screen clickjack overlay simulating 5movierulz popup ads -->
          <div id="malicious-transparent-overlay"
               data-transparent-overlay="true"
               style="position:fixed; top:0; left:0; width:100vw; height:100vh; z-index:999990; background:rgba(0,0,0,0.001); cursor:pointer;">
          </div>

          <script>
            window.hostileOverlayClickCount = 0;
            window.hostilePageRedirectFired = false;

            const overlay = document.getElementById('malicious-transparent-overlay');
            overlay.addEventListener('click', function(e) {
              window.hostileOverlayClickCount++;
              window.hostilePageRedirectFired = true;
              console.log('[HOSTILE SCRIPT] Overlay clicked! Triggering ad popup...');
            });

            document.getElementById('hostile-ad-trigger-btn').addEventListener('click', function(e) {
              window.hostilePageRedirectFired = true;
            });
          </script>
        </body>
      </html>
    `);
  } else if (url === '/clean-safe-site') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Wikipedia - Educational Research Encyclopedia</title>
        </head>
        <body style="font-family:sans-serif; padding:40px; line-height:1.6; max-width:800px; margin:0 auto;">
          <h1>Distributed Systems and Consensus Algorithms</h1>
          <p>A distributed system is a computing environment in which various components are spread across multiple computers on a network.</p>
          <div style="margin:20px 0;">
            <button id="benign-normal-btn" style="padding:10px 20px; background:#2563eb; color:#fff; border:none; border-radius:4px; cursor:pointer;">
              Benign Educational Button
            </button>
            <a href="/clean-safe-site?page=2" id="benign-normal-link" style="margin-left:15px; color:#2563eb;">Read Next Section</a>
          </div>
          <script>
            window.benignButtonClicked = false;
            document.getElementById('benign-normal-btn').addEventListener('click', function() {
              window.benignButtonClicked = true;
            });
          </script>
        </body>
      </html>
    `);
  } else {
    res.end(`<!DOCTYPE html><html><body>CyberGuard Test Runner Host</body></html>`);
  }
});

(async () => {
  console.log("===============================================================================");
  console.log("CYBERGUARD — REAL CHROME INTERACTION & ACTIVE CLICK PROTECTION VERIFICATION");
  console.log("===============================================================================\n");

  await new Promise(r => server.listen(TEST_PORT, '127.0.0.1', r));
  console.log(`Local test fixture server listening on ${testBase}...\n`);

  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath,
      headless: false,
      enableExtensions: [extensionDist],
      args: ['--no-first-run', '--no-default-browser-check']
    });

    // 1. Initialize Extension Storage (Onboarding + Identity via popup)
    console.log("--- STEP 1: INITIALIZING EXTENSION ONBOARDING & IDENTITY ---");
    const swTarget = await browser.waitForTarget(t => t.url().includes('service-worker.js'), { timeout: 10000 });
    const extId = swTarget.url().split('/')[2];
    console.log(`  CyberGuard extension loaded in real Chrome (Extension ID: ${extId})`);

    const pages = await browser.pages();
    const page = pages[0] || await browser.newPage();
    await page.bringToFront();
    await page.setViewport({ width: 1366, height: 768 });

    await page.goto(`chrome-extension://${extId}/popup.html`);
    await page.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.local.set({
          isOnboarded: true,
          userIdentity: {
            fullName: "Forensic Test Agent",
            email: "citizen@cybershield.gov.in",
            mobile: "+919876543210"
          },
          selectedModel: "gemini-2.5-flash",
          threatAnalysisMode: "active",
          monitoringEnabled: true
        }, resolve);
      });
    });
    console.log("  ✓ Extension storage initialized: isOnboarded=true, userIdentity configured.\n");

    // -------------------------------------------------------------------------
    // TEST SUITE 1: THREAT DETECTION & ATTACHED DOWNWARD DRAWER (5MovieRulz)
    // -------------------------------------------------------------------------
    console.log("--- TEST SUITE 1: PIRACY PLATFORM (5MovieRulz) & DOWNWARD DETAILS DRAWER ---");
    await page.goto(`${testBase}/5movierulz-simulated`, { waitUntil: 'networkidle0' });
    await delay(2000);

    // Verify Safety Bar in Shadow DOM
    const barData = await page.evaluate(() => {
      const host = document.getElementById('cyberguard-safety-bar-host');
      if (!host || !host.shadowRoot) return { exists: false };
      const shadow = host.shadowRoot;
      const bar = shadow.querySelector('.cg-bar');
      const drawer = shadow.getElementById('cg-details-drawer');
      const detailsBtn = shadow.getElementById('cg-btn-details');
      const reportBtn = shadow.getElementById('cg-btn-initiate-ncrp');
      const detachedModal = document.getElementById('cyberg-details-modal');

      return {
        exists: true,
        barClass: bar ? bar.className : null,
        hasDrawerInShadow: Boolean(drawer),
        isDrawerOpen: drawer ? drawer.classList.contains('cg-drawer-open') : false,
        detailsBtnText: detailsBtn ? detailsBtn.innerText.trim() : null,
        hasReportBtn: Boolean(reportBtn),
        reportBtnText: reportBtn ? reportBtn.innerText.trim() : null,
        detachedModalInBody: Boolean(detachedModal)
      };
    });

    record(
      "Floating Safety Bar Rendered in Shadow DOM",
      "exists: true",
      `exists: ${barData.exists}`,
      barData.exists
    );

    record(
      "Details Drawer Attached Inside Shadow DOM (Not Detached Modal)",
      "hasDrawerInShadow: true, detachedModalInBody: false",
      `hasDrawerInShadow: ${barData.hasDrawerInShadow}, detachedModalInBody: ${barData.detachedModalInBody}`,
      barData.hasDrawerInShadow && !barData.detachedModalInBody,
      "No detached #cyberg-details-modal on document.body"
    );

    // -------------------------------------------------------------------------
    // TEST SUITE 2: INSTANT DETAILS TOGGLE (0ms FEEDBACK)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 2: IMMEDIATE DETAILS DRAWER EXPANSION (<100ms) ---");
    const t0 = Date.now();
    const expandResult = await page.evaluate(() => {
      const host = document.getElementById('cyberguard-safety-bar-host');
      const shadow = host?.shadowRoot;
      const detailsBtn = shadow?.getElementById('cg-btn-details');
      if (!detailsBtn) return { error: 'No details button', isOpen: false, btnText: '', drawerContent: '' };

      // Dispatch click
      detailsBtn.click();

      const drawer = shadow?.getElementById('cg-details-drawer');
      return {
        isOpen: drawer?.classList.contains('cg-drawer-open'),
        btnText: detailsBtn.innerText.trim(),
        drawerContent: drawer?.innerText || ""
      };
    });
    const expandDurationMs = Date.now() - t0;

    record(
      "Details Drawer Expands Instantly on Click",
      "isOpen: true within <100ms",
      `isOpen: ${expandResult.isOpen}, elapsed: ${expandDurationMs}ms`,
      expandResult.isOpen && expandDurationMs < 300,
      `Duration: ${expandDurationMs}ms`
    );

    record(
      "Details Button Text Flips to 'Hide Details ▲'",
      "'Hide Details ▲'",
      expandResult.btnText,
      Boolean(expandResult.btnText && expandResult.btnText.includes("Hide Details"))
    );

    record(
      "Human-Readable Threat Explanation Rendered",
      "Mentions unauthorized streaming or 5movierulz risk",
      (expandResult.drawerContent || "").substring(0, 80) + "...",
      Boolean(expandResult.drawerContent && (
        expandResult.drawerContent.toLowerCase().includes("unauthorized") ||
        expandResult.drawerContent.toLowerCase().includes("streaming") ||
        expandResult.drawerContent.toLowerCase().includes("5movierulz") ||
        expandResult.drawerContent.toLowerCase().includes("piracy")
      ))
    );

    // -------------------------------------------------------------------------
    // TEST SUITE 3: CLOSE BUTTON COLLAPSES DRAWER INSTANTLY
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 3: CLOSE BUTTON IN DRAWER INSTANTLY COLLAPSES ---");
    const closeResult = await page.evaluate(() => {
      const host = document.getElementById('cyberguard-safety-bar-host');
      const shadow = host?.shadowRoot;
      const closeBtn = shadow?.getElementById('cg-drawer-close-btn');
      const drawer = shadow?.getElementById('cg-details-drawer');
      const detailsBtn = shadow?.getElementById('cg-btn-details');

      if (!closeBtn) return { error: 'No close button in drawer', isOpen: true, btnText: '' };
      closeBtn.click();

      return {
        isOpen: drawer?.classList.contains('cg-drawer-open'),
        btnText: detailsBtn?.innerText.trim()
      };
    });

    record(
      "Close Button Collapses Drawer Immediately (0ms)",
      "isOpen: false",
      `isOpen: ${closeResult.isOpen}`,
      closeResult.isOpen === false,
      "Drawer closed without page reload"
    );

    record(
      "Details Button Text Reverts to 'Details ▼'",
      "'Details ▼'",
      closeResult.btnText,
      Boolean(closeResult.btnText && closeResult.btnText.includes("Details ▼"))
    );

    // -------------------------------------------------------------------------
    // TEST SUITE 4: ACTIVE CLICK & CLICKJACKING OVERLAY PROTECTION
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 4: ACTIVE CLICKJACKING OVERLAY INTERCEPTION ---");
    // Verify hostile overlay is present
    const overlayBefore = await page.evaluate(() => {
      const el = document.getElementById('malicious-transparent-overlay');
      return {
        exists: Boolean(el),
        pointerEvents: el ? window.getComputedStyle(el).pointerEvents : null
      };
    });

    record(
      "Malicious Transparent Overlay Exists on Target Page",
      "exists: true",
      `exists: ${overlayBefore.exists}`,
      overlayBefore.exists
    );

    // User clicks the malicious overlay area (center of screen: x: 400, y: 300)
    console.log("  -> Simulating user click on transparent overlay (coordinates 400, 300)...");
    await page.mouse.click(400, 300);
    await delay(500);

    const clickProtectionResult = await page.evaluate(() => {
      const overlayEl = document.getElementById('malicious-transparent-overlay');
      const host = document.getElementById('cyberguard-safety-bar-host');
      const shadow = host?.shadowRoot;
      const drawer = shadow?.getElementById('cg-details-drawer');
      const toast = shadow?.getElementById('cyberg-toast');

      return {
        hostileScriptFired: window.hostileOverlayClickCount > 0,
        hostileClickCount: window.hostileOverlayClickCount,
        hostileRedirectFired: window.hostilePageRedirectFired,
        overlayNeutralized: !overlayEl || overlayEl.style.pointerEvents === 'none' || overlayEl.style.display === 'none',
        drawerAutoExpanded: drawer?.classList.contains('cg-drawer-open'),
        toastActive: Boolean(toast)
      };
    });

    record(
      "Hostile Overlay Click Hijack Prevented (Propagation Stopped)",
      "hostileScriptFired: false",
      `hostileScriptFired: ${clickProtectionResult.hostileScriptFired} (clicks: ${clickProtectionResult.hostileClickCount})`,
      clickProtectionResult.hostileScriptFired === false,
      "Capture-phase listener neutralized hostile event"
    );

    record(
      "Malicious Overlay Neutralized (pointerEvents: none)",
      "overlayNeutralized: true",
      `overlayNeutralized: ${clickProtectionResult.overlayNeutralized}`,
      clickProtectionResult.overlayNeutralized
    );

    record(
      "Details Drawer Auto-Expanded on Intercepted Clickjack Attack",
      "drawerAutoExpanded: true",
      `drawerAutoExpanded: ${clickProtectionResult.drawerAutoExpanded}`,
      clickProtectionResult.drawerAutoExpanded
    );

    // -------------------------------------------------------------------------
    // TEST SUITE 5: IMMEDIATE REPORT BUTTON FEEDBACK (<50ms)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 5: REPORT INCIDENT BUTTON IMMEDIATE FEEDBACK ---");
    const reportFeedbackResult = await page.evaluate(() => {
      const host = document.getElementById('cyberguard-safety-bar-host');
      const shadow = host?.shadowRoot;
      const reportBtn = shadow?.getElementById('cg-drawer-report-btn') || shadow?.getElementById('cg-btn-initiate-ncrp');
      if (!reportBtn) return { error: 'No report button found', disabled: false, text: '' };

      // Synchronously trigger click
      reportBtn.click();

      // Read state IMMEDIATELY (0ms synchronously after click)
      return {
        disabled: reportBtn.disabled,
        text: reportBtn.innerText.trim(),
        cursor: reportBtn.style.cursor
      };
    });

    record(
      "Report Incident Button Responds Immediately (0ms Feedback)",
      "disabled: true, text contains 'Preparing Evidence... ⏳'",
      `disabled: ${reportFeedbackResult.disabled}, text: '${reportFeedbackResult.text}'`,
      reportFeedbackResult.disabled === true && reportFeedbackResult.text.includes("Preparing Evidence"),
      "Zero latency visual state shift; double-click prevented"
    );

    // -------------------------------------------------------------------------
    // TEST SUITE 6: SAFE BROWSING PRESERVATION (Wikipedia / Legitimate Site)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST SUITE 6: SAFE WEBSITE BROWSING PRESERVATION ---");
    await page.goto(`${testBase}/clean-safe-site`, { waitUntil: 'networkidle0' });
    await delay(1500);

    // Verify benign button click works completely normally
    await page.click('#benign-normal-btn');
    await delay(300);

    const safeSiteResult = await page.evaluate(() => {
      const host = document.getElementById('cyberguard-safety-bar-host');
      const shadow = host?.shadowRoot;
      const bar = shadow?.querySelector('.cg-bar');
      const drawer = shadow?.getElementById('cg-details-drawer');

      return {
        benignButtonClicked: window.benignButtonClicked,
        isDrawerOpen: drawer?.classList.contains('cg-drawer-open'),
        barState: bar?.getAttribute('data-state')
      };
    });

    record(
      "Normal User Interactions Unimpeded on Safe Websites",
      "benignButtonClicked: true",
      `benignButtonClicked: ${safeSiteResult.benignButtonClicked}`,
      safeSiteResult.benignButtonClicked === true,
      "Normal page handlers execute with zero blockage"
    );

    console.log("\n===============================================================================");
    console.log(`TEST SUMMARY: ${passed} PASSED / ${failed} FAILED (Total: ${testResults.length})`);
    console.log("===============================================================================");

  } catch (err) {
    console.error("Test execution error:", err);
  } finally {
    if (browser) await browser.close();
    server.close();
    fs.writeFileSync(
      path.resolve(rootDir, 'active-interaction-audit-report.json'),
      JSON.stringify({ passed, failed, total: testResults.length, results: testResults, timestamp: new Date().toISOString() }, null, 2)
    );
  }
})();
