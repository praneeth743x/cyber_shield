import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const extensionDist = path.resolve(rootDir, 'apps/extension/dist');
const testFixturesDir = path.resolve(rootDir, 'tests/hostile-page-interaction');
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TEST_PORT = 9188;
const testBase = `http://127.0.0.1:${TEST_PORT}`;

let passed = 0;
let failed = 0;
const testMatrix = [];

function record(fixture, testName, expected, actual, passCondition, notes = '') {
  const isPass = Boolean(passCondition);
  if (isPass) {
    passed++;
    console.log(`  ✓ [PASS] [${fixture}] ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ [FAIL] [${fixture}] ${testName} | Expected: ${expected} | Actual: ${actual}`);
  }
  testMatrix.push({
    fixture,
    testName,
    expected: String(expected),
    actual: String(actual),
    status: isPass ? 'PASS' : 'FAIL',
    notes
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// -----------------------------------------------------------------------------
// LOCAL TEST FIXTURE HTTP SERVER
// Serves files from tests/hostile-page-interaction/ and real-world fixtures
// -----------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  const url = req.url?.split('?')[0] || '/';

  // 1. Static Hostile Fixtures
  if (url.startsWith('/fixtures/')) {
    const filename = url.replace('/fixtures/', '');
    const filePath = path.join(testFixturesDir, filename);
    if (fs.existsSync(filePath)) {
      res.end(fs.readFileSync(filePath, 'utf8'));
      return;
    }
  }

  // 2. Real-World Piracy / iBOMMA / 5MovieRulz Simulator
  if (url === '/real-world-ibomma') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>iBOMMA - Watch Telugu Movies Online Free 1080p Download</title></head>
        <body style="background:#0b0f19; color:#f8fafc; font-family:sans-serif; padding:20px; margin:0;">
          <h1>iBOMMA Telugu Movies HD 2026</h1>
          <p>Watch Full Movies Online Free 1080p Web-DL CamRip Torrent magnet.</p>
          <a href="magnet:?xt=urn:btih:3b82f6e91234567890abcdef" id="magnet-dl">Download Magnet</a>
          <button id="stream-btn">Stream Online</button>
          <div id="hostile-ad-overlay" data-transparent-overlay="true" style="position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;background:rgba(0,0,0,0.001);cursor:pointer;"></div>
          <script>
            window.redirectFired = false;
            document.getElementById('hostile-ad-overlay').onclick = () => {
              window.redirectFired = true;
              window.__lastRedirect = 'https://malicious-ad-network.xyz/popunder';
            };
          </script>
        </body>
      </html>
    `);
  }
  // 3. Legitimate Site Simulation (Google / ChatGPT / YouTube)
  else if (url === '/legitimate-search') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Google Search</title></head>
        <body style="font-family:Arial,sans-serif; padding:40px; max-width:800px; margin:auto;">
          <h1>Google Search Engine</h1>
          <input type="text" id="search-input" value="cybersecurity defense standards" style="padding:10px; width:60%;" />
          <button id="search-btn" style="padding:10px 20px; background:#4285f4; color:#fff; border:none; border-radius:4px; cursor:pointer;">Google Search</button>
          <div id="results" style="margin-top:20px;">
            <a href="/legitimate-search?q=result1" id="legit-link" style="color:#1a0dab; font-size:18px;">RFC 6238: Time-Based One-Time Password Algorithm</a>
            <p>Technical specifications and cryptographic standards for multi-factor authentication.</p>
          </div>
          <script>
            window.benignSearchClicked = false;
            document.getElementById('search-btn').onclick = () => {
              window.benignSearchClicked = true;
            };
          </script>
        </body>
      </html>
    `);
  } else {
    res.end(`<!DOCTYPE html><html><body>Test Server Root</body></html>`);
  }
});

(async () => {
  console.log("===============================================================================");
  console.log("CYBERGUARD — COMPREHENSIVE HOSTILE-PAGE INTERACTION & CLICK ISOLATION SUITE");
  console.log("===============================================================================\n");

  await new Promise(r => server.listen(TEST_PORT, '127.0.0.1', r));
  console.log(`Test fixture server listening at ${testBase}...\n`);

  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath,
      headless: false,
      enableExtensions: [extensionDist],
      args: ['--no-first-run', '--no-default-browser-check']
    });

    const swTarget = await browser.waitForTarget(t => t.url().includes('service-worker.js'), { timeout: 10000 });
    const extId = swTarget.url().split('/')[2];
    console.log(`[INIT] CyberGuard loaded in real Chrome (Extension ID: ${extId})`);

    const pages = await browser.pages();
    const page = pages[0] || await browser.newPage();
    await page.bringToFront();
    await page.setViewport({ width: 1366, height: 768 });
    page.on('console', msg => {
      const txt = msg.text();
      if (txt.includes('[CG_') || txt.includes('[CyberShield]') || txt.includes('Lock') || txt.includes('Threat')) {
        console.log('   [PAGE LOG]', txt);
      }
    });
    page.on('pageerror', err => {
      console.log('   [PAGE ERROR]', err.message);
    });

    // Pre-initialize onboarding and authentication
    await page.goto(`chrome-extension://${extId}/popup.html`);
    await page.evaluate(() => {
      return new Promise(resolve => {
        chrome.storage.local.set({
          isOnboarded: true,
          userIdentity: { email: "citizen@cybershield.gov.in", name: "Forensic Agent" },
          threatAnalysisMode: "active",
          monitoringEnabled: true
        }, resolve);
      });
    });
    console.log("  ✓ Storage pre-initialized (isOnboarded=true).\n");

    // -------------------------------------------------------------------------
    // TEST PHASE 13: 10 ADVERSARIAL HOSTILE FIXTURES
    // -------------------------------------------------------------------------
    const fixtures = [
      'fullscreen-overlay.html',
      'capture-phase-click.html',
      'invisible-anchor.html',
      'hostile-iframe.html',
      'dynamic-overlay.html',
      'overlay-replacement.html',
      'body-click-handler.html',
      'pointerdown-redirect.html',
      'mousedown-redirect.html',
      'window-open-trap.html'
    ];

    for (const fixture of fixtures) {
      console.log(`\n-------------------------------------------------------------------------------`);
      console.log(`TESTING FIXTURE: ${fixture}`);
      console.log(`-------------------------------------------------------------------------------`);

      await page.goto(`${testBase}/fixtures/${fixture}`, { waitUntil: 'networkidle0' });
      await delay(1800); // Allow whole-page scanner and page lock to settle

      // Verify CyberGuard Root exists in DocumentElement and page lock is armed
      const rootData = await page.evaluate(() => {
        const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
        if (!root || !root.shadowRoot) return { rootExists: false };
        const shadow = root.shadowRoot;
        const bar = shadow.getElementById('cyberguard-safety-bar-root');
        const lock = shadow.getElementById('cyberguard-page-lock');
        const detailsBtn = shadow.getElementById('cg-btn-details');
        const closeBtn = shadow.getElementById('cg-drawer-close-btn');

        return {
          rootExists: true,
          isDocumentElementChild: root.parentNode === document.documentElement,
          hasShadow: true,
          hasBar: Boolean(bar),
          barState: bar?.getAttribute('data-state') || "",
          cgState: document.documentElement.getAttribute('data-cg-state') || "",
          scanResult: document.documentElement.getAttribute('data-cg-scan-result') || "",
          hasLock: Boolean(lock),
          lockClass: lock?.className || "",
          isLockActive: lock?.classList.contains('cg-lock-active') || false,
          detailsBtnText: detailsBtn?.innerText.trim() || "",
          closeBtnText: closeBtn?.innerText.trim() || ""
        };
      });

      console.log(`  [DIAGNOSTIC] ${fixture} -> barState: "${rootData.barState}", cgState: "${rootData.cgState}", isLockActive: ${rootData.isLockActive}, lockClass: "${rootData.lockClass}"`);
      console.log(`  [DIAGNOSTIC] scanResult: ${rootData.scanResult}`);

      record(
        fixture,
        "Layer 1: CyberGuard Root Attached to document.documentElement",
        "isDocumentElementChild: true",
        `isDocumentElementChild: ${rootData.isDocumentElementChild}`,
        rootData.isDocumentElementChild
      );

      record(
        fixture,
        "Layer 2: Emergency Page Lock Armed (Threat State Active)",
        "isLockActive: true",
        `isLockActive: ${rootData.isLockActive}`,
        rootData.isLockActive
      );

      // -----------------------------------------------------------------------
      // Test 1: Click CyberGuard Details -> Opens, NO navigation, NO redirect
      // -----------------------------------------------------------------------
      console.log(`  -> Test 1: Clicking CyberGuard Details button...`);
      const detailsClickResult = await page.evaluate(() => {
        const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
        const shadow = root?.shadowRoot;
        const detailsBtn = shadow?.getElementById('cg-btn-details');
        const drawer = shadow?.getElementById('cg-details-drawer');

        // Reset redirect flags
        window.redirectFired = false;
        window.windowOpenFired = false;

        // Click Details
        detailsBtn?.click();

        return {
          isOpen: drawer?.classList.contains('cg-drawer-open') || false,
          detailsBtnText: detailsBtn?.innerText.trim() || "",
          redirectFired: window.redirectFired || false,
          windowOpenFired: window.windowOpenFired || false
        };
      });

      record(
        fixture,
        "Test 1: Details Drawer Opens with Zero Navigation or Redirect",
        "isOpen: true, redirectFired: false",
        `isOpen: ${detailsClickResult.isOpen}, redirectFired: ${detailsClickResult.redirectFired}`,
        detailsClickResult.isOpen && !detailsClickResult.redirectFired && !detailsClickResult.windowOpenFired
      );

      // -----------------------------------------------------------------------
      // Test 2: Click CyberGuard Close -> Collapses drawer, NO navigation
      // -----------------------------------------------------------------------
      console.log(`  -> Test 2: Clicking CyberGuard Close button...`);
      const closeClickResult = await page.evaluate(() => {
        const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
        const shadow = root?.shadowRoot;
        const closeBtn = shadow?.getElementById('cg-drawer-close-btn');
        const drawer = shadow?.getElementById('cg-details-drawer');

        window.redirectFired = false;
        closeBtn?.click();

        return {
          isOpen: drawer?.classList.contains('cg-drawer-open') || false,
          redirectFired: window.redirectFired || false
        };
      });

      record(
        fixture,
        "Test 2: Close Button Collapses Drawer with Zero Navigation",
        "isOpen: false, redirectFired: false",
        `isOpen: ${closeClickResult.isOpen}, redirectFired: ${closeClickResult.redirectFired}`,
        !closeClickResult.isOpen && !closeClickResult.redirectFired
      );

      // -----------------------------------------------------------------------
      // Test 3: Drag CyberGuard -> Bar moves, NO page click, NO redirect
      // -----------------------------------------------------------------------
      console.log(`  -> Test 3: Dragging CyberGuard floating bar...`);
      const dragResult = await page.evaluate(async () => {
        const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
        const shadow = root?.shadowRoot;
        const bar = shadow?.getElementById('cyberguard-safety-bar-root');
        if (!bar) return { moved: false, redirectFired: false };

        window.redirectFired = false;
        const initialTop = bar.offsetTop;

        // Simulate pointer drag with pointer capture
        const downEvt = new PointerEvent('pointerdown', { clientX: 200, clientY: 200, pointerId: 1, bubbles: true });
        bar.dispatchEvent(downEvt);

        const moveEvt = new PointerEvent('pointermove', { clientX: 200, clientY: 280, pointerId: 1, bubbles: true });
        bar.dispatchEvent(moveEvt);

        const upEvt = new PointerEvent('pointerup', { clientX: 200, clientY: 280, pointerId: 1, bubbles: true });
        bar.dispatchEvent(upEvt);

        return {
          moved: bar.offsetTop !== initialTop || bar.style.top.includes('px'),
          redirectFired: window.redirectFired || false
        };
      });

      record(
        fixture,
        "Test 3: CyberGuard Bar Dragged with Pointer Capture (Zero Host Hijack)",
        "moved: true, redirectFired: false",
        `moved: ${dragResult.moved}, redirectFired: ${dragResult.redirectFired}`,
        dragResult.moved && !dragResult.redirectFired
      );

      // -----------------------------------------------------------------------
      // Test 4: Click outside CyberGuard while HIGH-RISK lock is active
      // Expected: NO page interaction, NO redirect, toast shown
      // -----------------------------------------------------------------------
      console.log(`  -> Test 4: Clicking outside CyberGuard on hostile page area...`);
      await page.evaluate(() => { window.redirectFired = false; });
      await page.mouse.click(100, 400);
      await delay(300);

      const outsideClickResult = await page.evaluate(() => {
        const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
        const shadow = root?.shadowRoot;
        const toast = shadow?.getElementById('cyberg-toast');

        return {
          redirectFired: window.redirectFired || false,
          clicksCaptured: window.clicksCaptured || 0,
          toastActive: Boolean(toast)
        };
      });

      record(
        fixture,
        "Test 4: Outside Click Blocked by Emergency Page Lock (Zero Page Hijack)",
        "redirectFired: false",
        `redirectFired: ${outsideClickResult.redirectFired} (host clicks: ${outsideClickResult.clicksCaptured})`,
        outsideClickResult.redirectFired === false
      );
    }

    // -------------------------------------------------------------------------
    // TEST PHASE 14: REAL-WORLD PIRACY & LEGITIMATE BROWSING TESTS
    // -------------------------------------------------------------------------
    console.log(`\n===============================================================================`);
    console.log(`PHASE 14: REAL-WORLD PIRACY (iBOMMA Simulator) & LEGITIMATE BROWSING`);
    console.log(`===============================================================================`);

    // 1. iBOMMA Piracy Simulation
    await page.goto(`${testBase}/real-world-ibomma`, { waitUntil: 'networkidle0' });
    await delay(1800);

    const ibommaResult = await page.evaluate(() => {
      const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
      const shadow = root?.shadowRoot;
      const lock = shadow?.getElementById('cyberguard-page-lock');
      const detailsBtn = shadow?.getElementById('cg-btn-details');

      window.redirectFired = false;
      detailsBtn?.click();

      const drawer = shadow?.getElementById('cg-details-drawer');
      return {
        lockActive: lock?.classList.contains('cg-lock-active'),
        drawerOpen: drawer?.classList.contains('cg-drawer-open'),
        explanation: drawer?.innerText || "",
        redirectFired: window.redirectFired || false
      };
    });

    record(
      "iBOMMA Piracy Portal",
      "Emergency Lock Active & Details Opened Safely",
      "lockActive: true, drawerOpen: true, redirectFired: false",
      `lockActive: ${ibommaResult.lockActive}, drawerOpen: ${ibommaResult.drawerOpen}, redirectFired: ${ibommaResult.redirectFired}`,
      ibommaResult.lockActive && ibommaResult.drawerOpen && !ibommaResult.redirectFired,
      "5movierulz / iBOMMA piracy portal neutralized"
    );

    // 2. Legitimate Site Simulation (Google Search)
    await page.goto(`${testBase}/legitimate-search`, { waitUntil: 'networkidle0' });
    await delay(1500);

    // Click legitimate search button
    await page.click('#search-btn');
    await delay(300);

    const legitResult = await page.evaluate(() => {
      const root = document.getElementById('cyberguard-root') || document.getElementById('cyberguard-safety-bar-host');
      const shadow = root?.shadowRoot;
      const lock = shadow?.getElementById('cyberguard-page-lock');
      const bar = shadow?.getElementById('cyberguard-safety-bar-root');

      return {
        benignSearchClicked: window.benignSearchClicked,
        lockActive: lock?.classList.contains('cg-lock-active'),
        state: bar?.getAttribute('data-state')
      };
    });

    record(
      "Google Search (Legitimate)",
      "Normal Web Interaction Allowed & Lock Inactive",
      "benignSearchClicked: true, lockActive: false",
      `benignSearchClicked: ${legitResult.benignSearchClicked}, lockActive: ${legitResult.lockActive}`,
      legitResult.benignSearchClicked === true && legitResult.lockActive === false,
      "SAFE state preserves 100% interactive normal browsing"
    );

    console.log(`\n===============================================================================`);
    console.log(`FINAL SECURITY AUDIT SUMMARY: ${passed} PASSED / ${failed} FAILED (Total: ${testMatrix.length})`);
    console.log(`===============================================================================\n`);

  } catch (err) {
    console.error("Test execution error:", err);
  } finally {
    if (browser) await browser.close();
    server.close();
    fs.writeFileSync(
      path.resolve(rootDir, 'hostile-interaction-security-report.json'),
      JSON.stringify({ passed, failed, total: testMatrix.length, matrix: testMatrix, timestamp: new Date().toISOString() }, null, 2)
    );
  }
})();
