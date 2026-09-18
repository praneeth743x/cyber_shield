import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const extensionDist = path.resolve(rootDir, 'apps/extension/dist');
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TEST_PORT = 8999;
const testBase = `http://127.0.0.1:${TEST_PORT}`;

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Local HTTP Server to serve real HTTP pages matching extension manifest <all_urls>
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  if (req.url === '/ibomma') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>iBOMMA - Watch Telugu Movies Online Free Download</title>
        </head>
        <body style="background:#111; color:#fff; min-height:1000px; padding:20px;">
          <h1>iBOMMA Exclusive Telugu Movies 2026</h1>
          <p>Download full movies in 1080p Web-DL HDRip. Torrent magnet links below.</p>
          <div style="margin:20px 0;">
            <a href="magnet:?xt=urn:btih:sample123" id="magnet-link" style="color:#00e5ff;">Download Movie (Magnet Torrent)</a>
          </div>
          <button id="play-btn" style="padding:10px 20px;">Play Movie Online</button>
        </body>
      </html>
    `);
  } else if (req.url === '/demo/betting') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>4rabet Online Sports Betting & Live Casino Odds</title>
        </head>
        <body style="background:#0f172a; color:#fff; min-height:1000px; padding:20px;">
          <h1>4rabet Live Sportsbook - Place Bets Now</h1>
          <p>Online casino, live roulette, aviator crash game, instant withdrawal bonus.</p>
          <form action="https://external-betting-gateway.com/deposit" method="POST">
            <input type="text" name="amount" placeholder="Deposit Cash INR" />
            <input type="password" name="pin" placeholder="Security PIN" />
            <button type="submit">Place Bet</button>
          </form>
          <a href="https://1xbet.com/live" id="bet-link">Go to 1xbet Mirror</a>
        </body>
      </html>
    `);
  } else if (req.url === '/overlay') {
    res.end(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Special Promotional Article</title>
        </head>
        <body style="padding:20px;">
          <h1>Harmless Looking Article</h1>
          <p>Read our interesting story below...</p>
          <div id="test-invisible-overlay" data-transparent-overlay="true" style="position:fixed; top:0; left:0; width:100%; height:100%; z-index:99999; opacity:0; background:transparent;"></div>
        </body>
      </html>
    `);
  } else {
    res.end(`<!DOCTYPE html><html><head><title>Clean Page</title></head><body><h1>Clean</h1></body></html>`);
  }
});

(async () => {
  console.log("===============================================================================");
  console.log("CYBERGUARD — ZERO-CURSOR-DEPENDENCY & WHOLE-PAGE DOM ENGINE VERIFICATION");
  console.log("===============================================================================\n");

  await new Promise((resolve) => server.listen(TEST_PORT, '127.0.0.1', resolve));
  console.log(`Local test fixture server listening on ${testBase}...`);

  let browser;
  try {
    console.log("Launching Chrome with unpacked CyberGuard extension...");
    browser = await puppeteer.launch({
      executablePath: chromePath,
      headless: false,
      enableExtensions: [extensionDist]
    });

    assert(browser !== null, "Browser initialized successfully");

    // Wait for extension service worker to register
    const swTarget = await browser.waitForTarget(t => t.url().includes('service-worker.js'), { timeout: 10000 });
    const extId = swTarget.url().split('/')[2];
    console.log(`CyberShield extension loaded successfully (ID: ${extId}).`);

    const pages = await browser.pages();
    const page = pages[0] || await browser.newPage();
    await page.bringToFront();
    await page.setViewport({ width: 1280, height: 800 });

    // Pre-initialize onboarding in extension storage via popup
    await page.goto(`chrome-extension://${extId}/popup.html`);
    await page.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.local.set({
          isOnboarded: true,
          userIdentity: { email: "citizen@cybershield.gov.in", name: "CyberShield User" },
          monitoringEnabled: true
        }, resolve);
      });
    });
    console.log("Extension storage pre-initialized (isOnboarded = true).");

    const capturedLogs = [];
    page.on('console', msg => {
      const text = msg.text();
      capturedLogs.push(text);
      if (text.startsWith('[CG_') || text.includes('CyberGuard') || text.includes('CyberShield')) {
        console.log(`    [Browser Console] ${text}`);
      }
    });

    // Attach CDP session to capture isolated world (content script) console events
    try {
      const cdpClient = await page.target().createCDPSession();
      await cdpClient.send('Runtime.enable');
      cdpClient.on('Runtime.consoleAPICalled', (event) => {
        const text = event.args.map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
        if (!capturedLogs.includes(text)) {
          capturedLogs.push(text);
          if (text.startsWith('[CG_') || text.includes('CyberGuard') || text.includes('CyberShield')) {
            console.log(`    [CDP ContentScript Console] ${text}`);
          }
        }
      });
    } catch (cdpErr) {
      console.warn("CDP session attachment note:", cdpErr.message);
    }

    async function getSafetyBarState() {
      return await page.evaluate(() => {
        const host = document.getElementById('cyberguard-safety-bar-host');
        const root = host?.shadowRoot?.getElementById('cyberguard-safety-bar-root');
        return root?.getAttribute('data-state') || host?.getAttribute('data-state') || document.documentElement.getAttribute('data-cg-security-state') || document.documentElement.getAttribute('data-cg-state') || null;
      });
    }

    async function getScanResult() {
      return await page.evaluate(() => {
        const raw = document.documentElement.getAttribute('data-cg-scan-result');
        if (!raw) return null;
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
      });
    }

    async function getLastMutation() {
      return await page.evaluate(() => {
        return document.documentElement.getAttribute('data-cg-last-mutation');
      });
    }

    // -------------------------------------------------------------------------
    // TEST 1: STATIONARY MOUSE ON PIRACY FIXTURE (iBOMMA)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 1: STATIONARY MOUSE ON PIRACY SITE (iBOMMA EMULATION) ---");
    capturedLogs.length = 0;

    await page.goto(`${testBase}/ibomma`, { waitUntil: 'domcontentloaded' });
    console.log("  Page content loaded. Waiting 2500ms with stationary mouse...");
    await delay(2500);

    const scanResult1 = await getScanResult();
    const hasScanStart = capturedLogs.some(l => l.includes('[CG_PAGE_SCAN_START]')) || !!scanResult1;
    const hasDomScan = capturedLogs.some(l => l.includes('[CG_DOM_SCAN]')) || (scanResult1?.domStats?.totalElements > 0);
    const hasFormScan = capturedLogs.some(l => l.includes('[CG_FORM_SCAN]')) || (scanResult1?.forms !== undefined);
    const hasLinkScan = capturedLogs.some(l => l.includes('[CG_LINK_SCAN]')) || (scanResult1?.links !== undefined);
    const hasScriptScan = capturedLogs.some(l => l.includes('[CG_SCRIPT_SCAN]')) || (scanResult1?.scripts !== undefined);
    const hasIframeScan = capturedLogs.some(l => l.includes('[CG_IFRAME_SCAN]')) || (scanResult1?.iframes !== undefined);
    const hasLocalScore = capturedLogs.some(l => l.includes('[CG_LOCAL_SCORE]') && l.includes('PIRACY')) || scanResult1?.categories?.includes('PIRACY');
    const hasFinalResult = capturedLogs.some(l => l.includes('[CG_FINAL_RESULT]') && l.includes('state=WARNING')) || scanResult1?.state === 'WARNING';

    assert(hasScanStart, "Whole-page scan started autonomously: [CG_PAGE_SCAN_START]");
    assert(hasDomScan && hasFormScan && hasLinkScan && hasScriptScan && hasIframeScan, "Full DOM inventories scanned (elements, forms, links, scripts, iframes)");
    assert(hasLocalScore, "PIRACY category detected autonomously without mouse movement: [CG_LOCAL_SCORE]");
    assert(hasFinalResult, "Continuous risk state evaluated to WARNING on load: [CG_FINAL_RESULT]");

    const barStateBeforeMove = await getSafetyBarState();
    assert(barStateBeforeMove === "WARNING", `Floating Safety Bar rendered with state="WARNING" (actual: ${barStateBeforeMove})`);

    console.log("  Moving mouse randomly across viewport to verify zero fluctuation...");
    await page.mouse.move(200, 200);
    await delay(200);
    await page.mouse.move(500, 300);
    await delay(200);
    await page.mouse.move(100, 500);
    await delay(200);
    await page.mouse.move(0, 0);
    await delay(500);

    const barStateAfterMove = await getSafetyBarState();
    assert(barStateAfterMove === "WARNING", `Floating Safety Bar remained locked on WARNING after mouse moves (actual: ${barStateAfterMove})`);


    // -------------------------------------------------------------------------
    // TEST 2: STATIONARY MOUSE ON ILLEGAL BETTING FIXTURE
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 2: STATIONARY MOUSE ON BETTING PLATFORM FIXTURE ---");
    capturedLogs.length = 0;

    await page.goto(`${testBase}/demo/betting`, { waitUntil: 'domcontentloaded' });
    console.log("  Betting page loaded. Waiting 2500ms with stationary mouse...");
    await delay(2500);

    const scanResult2 = await getScanResult();
    const hasBettingScore = capturedLogs.some(l => l.includes('[CG_LOCAL_SCORE]') && l.includes('ILLEGAL_BETTING')) || scanResult2?.categories?.includes('ILLEGAL_BETTING');
    const bettingBarState = await getSafetyBarState();

    assert(hasBettingScore, "ILLEGAL_BETTING category detected autonomously with stationary mouse");
    assert(bettingBarState === "WARNING" || bettingBarState === "HIGH_RISK", `Safety bar initialized to threat state (WARNING/HIGH_RISK) for betting site (actual: ${bettingBarState})`);

    await page.hover('#bet-link');
    await delay(300);
    const postHoverState = await getSafetyBarState();
    assert(postHoverState === bettingBarState, `Safety bar state did not fluctuate on hover (actual: ${postHoverState})`);


    // -------------------------------------------------------------------------
    // TEST 3: TRANSPARENT CLICKJACKING OVERLAY DETECTION
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 3: TRANSPARENT CLICKJACKING OVERLAY AUTONOMOUS DETECTION ---");
    capturedLogs.length = 0;

    await page.goto(`${testBase}/overlay`, { waitUntil: 'domcontentloaded' });
    console.log("  Overlay page loaded. Waiting 2500ms with stationary mouse...");
    await delay(2500);

    const scanResult3 = await getScanResult();
    const hasOverlayLog = capturedLogs.some(l => l.includes('[CG_OVERLAY_DETECTED]')) || scanResult3?.overlay === true;
    const hasRedirectCategory = capturedLogs.some(l => l.includes('UNAUTHORIZED_REDIRECT')) || scanResult3?.categories?.includes('UNAUTHORIZED_REDIRECT');
    const overlayBarState = await getSafetyBarState();

    assert(hasOverlayLog, "Transparent clickjacking layer detected autonomously on load: [CG_OVERLAY_DETECTED]");
    assert(hasRedirectCategory, "UNAUTHORIZED_REDIRECT category flagged for clickjacking overlay");
    assert(overlayBarState === "WARNING" || overlayBarState === "HIGH_RISK", `Safety bar rendered threat state (WARNING/HIGH_RISK) for clickjacking overlay without hover (actual: ${overlayBarState})`);


    // -------------------------------------------------------------------------
    // TEST 4: DYNAMIC MUTATION INJECTION & INCREMENTAL RESCAN
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 4: DYNAMIC DOM MUTATION INJECTION ---");
    capturedLogs.length = 0;

    await page.evaluate(() => {
      const dynScript = document.createElement('script');
      dynScript.textContent = 'console.log("injected script payload"); atob("aGVsbG8=");';
      document.body.appendChild(dynScript);

      const dynIframe = document.createElement('iframe');
      dynIframe.src = "https://hidden-tracking-iframe.net";
      dynIframe.style.display = "none";
      document.body.appendChild(dynIframe);
    });

    console.log("  Dynamic elements injected into DOM. Waiting 1000ms for debounced rescan...");
    await delay(1000);

    const lastMutation = await getLastMutation();
    const hasMutationLog = capturedLogs.some(l => l.includes('[CG_MUTATION]')) || !!lastMutation;
    assert(hasMutationLog, `Debounced MutationObserver detected injected script/iframe: [CG_MUTATION] (detail: ${lastMutation || 'log captured'})`);

  } catch (err) {
    console.error("Test execution error:", err);
    failed++;
  } finally {
    if (browser) {
      await browser.close();
      console.log("\nBrowser closed.");
    }
    server.close();
  }

  console.log("\n===============================================================================");
  console.log(`ACCEPTANCE TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("===============================================================================\n");
  process.exit(failed > 0 ? 1 : 0);
})();