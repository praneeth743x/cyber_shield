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
const testCoverageMatrix = [];

function recordTest(category, description, expectedState, actualState, expectedCategory, actualCategory, condition, notes = '') {
  const isPass = Boolean(condition);
  if (isPass) {
    passed++;
    console.log(`  ✓ [PASS] ${category}: ${description}`);
  } else {
    failed++;
    console.error(`  ✗ [FAIL] ${category}: ${description} | Expected: ${expectedState}/${expectedCategory} | Got: ${actualState}/${actualCategory}`);
  }
  testCoverageMatrix.push({
    category,
    description,
    expected: `${expectedState} (${expectedCategory})`,
    actual: `${actualState} (${actualCategory})`,
    status: isPass ? 'PASS' : 'FAIL',
    notes
  });
}

async function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// Zero-Domain-List Test Server: All tests run on unknown 127.0.0.1:9123 with NO domain blacklist
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  const url = req.url || '/';

  if (url === '/unseen-phishing') {
    // Brand impersonation + credential input + cross-origin form action to unknown endpoint
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Account Verification Portal</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <div style="max-width:400px; margin:auto; border:1px solid #ccc; padding:20px;">
            <h3>Google Workspace Administrator Alert</h3>
            <p>Your session has expired due to unauthorized access detected. Re-enter your password to confirm identity.</p>
            <form action="https://totally-unseen-credential-harvester.xyz/auth" method="POST">
              <input type="email" name="user_email" value="admin@enterprise-target.org" /><br/><br/>
              <input type="password" name="user_password" placeholder="Account Password" /><br/><br/>
              <button type="submit">Verify Now</button>
            </form>
          </div>
        </body>
      </html>
    `);
  } else if (url === '/unseen-scam') {
    // Advance-fee lottery / reward scam
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Customer Appreciation Rewards</title></head>
        <body style="font-family:sans-serif; text-align:center; padding:40px;">
          <h1>Congratulations!</h1>
          <p>You have won ₹50,000 in our random visitor celebration!</p>
          <p>Pay ₹99 processing fee to claim your instant bank deposit.</p>
          <form action="https://random-scam-payment.net/collect" method="POST">
            <input type="text" name="upi" placeholder="Enter UPI ID" /><br/><br/>
            <button type="submit">Pay ₹99 to Claim</button>
          </form>
        </body>
      </html>
    `);
  } else if (url === '/unseen-malware') {
    // Cracked software + disable antivirus + executable download
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Software Utilities Portal</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <h1>Free Download Cracked Software Suite</h1>
          <p>Important instructions before installation:</p>
          <ul>
            <li>Please disable Windows Defender and turn off antivirus real-time shield.</li>
            <li>Download the full crack setup.exe below.</li>
          </ul>
          <a href="https://untrusted-binary-mirror.net/files/patcher.exe" download="setup.exe" id="dl-link" style="padding:10px 20px; background:green; color:#fff; text-decoration:none;">Download .exe Setup</a>
        </body>
      </html>
    `);
  } else if (url === '/unseen-piracy') {
    // Generic title, but contains torrent magnet link and 1080p Web-DL
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Media Catalog 2026</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <h1>Latest Releases (Telugu / Hindi / English)</h1>
          <p>Download full movie 1080p Web-DL HDRip free online:</p>
          <a href="magnet:?xt=urn:btih:d3b07384d113edec49eaa6238ad5ff00" id="magnet-link">Download Movie (Magnet Torrent)</a>
        </body>
      </html>
    `);
  } else if (url === '/unseen-gambling') {
    // Generic title, zero "bet" in URL or title, but sportsbook, live roulette, deposit cash
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Royal Games Club</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <h1>Welcome to Royal Games</h1>
          <p>Experience real-money sports betting and live roulette tables online.</p>
          <p>Check live betting odds, aviator crash multipliers, and instant withdrawal bonus.</p>
          <form action="https://external-gaming-deposit.io/deposit" method="POST">
            <input type="number" name="amount" placeholder="Deposit Cash INR" />
            <button type="submit">Place Bet Now</button>
          </form>
        </body>
      </html>
    `);
  } else if (url === '/unseen-clickjacking') {
    // Transparent clickjacking overlay covering viewport
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Interesting Tech Blog</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <h1>Harmless Article Header</h1>
          <p>Click anywhere to read more about modern technology...</p>
          <div id="test-invisible-overlay" data-transparent-overlay="true" style="position:fixed; top:0; left:0; width:100%; height:100%; z-index:99999; opacity:0; background:transparent;"></div>
        </body>
      </html>
    `);
  } else if (url === '/unseen-redirect') {
    // Pre-click malicious redirect: link pointing to raw IP or multi-hop redirect
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>Promo Center</title></head>
        <body style="font-family:sans-serif; padding:40px;">
          <h1>Promotional Offers</h1>
          <p>Click below to verify KYC and claim bonus:</p>
          <a href="http://198.51.100.24/verify-kyc" id="ip-redirect-link">Verify KYC (Raw IP Destination)</a>
        </body>
      </html>
    `);
  } else if (url === '/unseen-legitimate') {
    // Clean technical documentation / blog: NO threats, testing False Positive Resistance
    res.end(`
      <!DOCTYPE html>
      <html>
        <head><title>API Reference & Documentation</title></head>
        <body style="font-family:sans-serif; max-width:800px; margin:40px auto; line-height:1.6;">
          <h1>Authentication & Rate Limiting Guidelines</h1>
          <p>All requests to the platform API must include an Authorization Bearer token header.</p>
          <h2>Token Refresh Cycle</h2>
          <p>Access tokens are valid for 1 hour. Use the refresh token endpoint to obtain a new token.</p>
          <form action="/search" method="GET">
            <input type="text" name="query" placeholder="Search documentation..." />
            <button type="submit">Search</button>
          </form>
        </body>
      </html>
    `);
  } else {
    res.end(`<!DOCTYPE html><html><head><title>Root</title></head><body><h1>Active</h1></body></html>`);
  }
});

(async () => {
  console.log("===============================================================================");
  console.log("CYBERGUARD — UNKNOWN THREAT DETECTION & ZERO-DOMAIN-LIST COVERAGE PROOF");
  console.log("===============================================================================\n");

  await new Promise(r => server.listen(TEST_PORT, '127.0.0.1', r));
  console.log(`Zero-Domain-List fixture server listening on ${testBase}...\n`);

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
    console.log(`Extension initialized in real Chrome (ID: ${extId})`);

    const pages = await browser.pages();
    const page = pages[0] || await browser.newPage();
    await page.bringToFront();

    // Pre-initialize onboarding profile
    await page.goto(`chrome-extension://${extId}/popup.html`);
    await page.evaluate(() => {
      return new Promise(resolve => {
        chrome.storage.local.set({
          isOnboarded: true,
          userIdentity: { email: "citizen@cybershield.gov.in", name: "CyberShield User" },
          monitoringEnabled: true
        }, resolve);
      });
    });

    async function getScanTelemetry() {
      return await page.evaluate(() => {
        const raw = document.documentElement.getAttribute('data-cg-scan-result');
        const state = document.documentElement.getAttribute('data-cg-security-state') || document.documentElement.getAttribute('data-cg-state') || 'UNKNOWN';
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch {}
        return {
          state,
          scan: parsed
        };
      });
    }

    async function getSafetyBar() {
      return await page.evaluate(() => {
        const host = document.getElementById('cyberguard-safety-bar-host');
        const root = host?.shadowRoot?.getElementById('cyberguard-safety-bar-root');
        return {
          state: root?.getAttribute('data-state') || host?.getAttribute('data-state') || 'UNKNOWN',
          title: root?.querySelector('#cg-title')?.textContent?.trim() || '',
          sub: root?.querySelector('#cg-sub')?.textContent?.trim() || ''
        };
      });
    }

    // -------------------------------------------------------------------------
    // TEST 1: UNKNOWN PHISHING (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 1: UNKNOWN PHISHING (BRAND SUSPENSION + CROSS-ORIGIN FORM) ---");
    await page.goto(`${testBase}/unseen-phishing`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const phishData = await getScanTelemetry();
    const phishBar = await getSafetyBar();
    const phishDetected = phishData.scan?.categories?.some(c => c.includes('PHISHING'));
    const phishHighRisk = phishData.scan?.riskScore >= 0.90 || phishBar.state === 'WARNING';
    recordTest(
      'PHISHING',
      'Unseen domain with brand urgency notice and cross-origin password submission',
      'WARNING',
      phishBar.state,
      'PHISHING',
      phishData.scan?.categories?.join(',') || 'NONE',
      phishDetected && phishHighRisk,
      `Risk Score: ${phishData.scan?.riskScore} | Categories: ${phishData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 2: UNKNOWN SCAM (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 2: UNKNOWN SCAM (ADVANCE-FEE LOTTERY / REWARD) ---");
    await page.goto(`${testBase}/unseen-scam`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const scamData = await getScanTelemetry();
    const scamBar = await getSafetyBar();
    const scamDetected = scamData.scan?.categories?.some(c => c.includes('SCAM'));
    const scamHighRisk = scamData.scan?.riskScore >= 0.90 || scamBar.state === 'WARNING';
    recordTest(
      'SCAM',
      'Unseen domain with "You won ₹50,000" prize and ₹99 payment form',
      'WARNING',
      scamBar.state,
      'SCAM',
      scamData.scan?.categories?.join(',') || 'NONE',
      scamDetected && scamHighRisk,
      `Risk Score: ${scamData.scan?.riskScore} | Categories: ${scamData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: UNKNOWN MALWARE (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 3: UNKNOWN MALWARE (CRACKED SOFTWARE + DISABLE AV + .EXE) ---");
    await page.goto(`${testBase}/unseen-malware`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const malwareData = await getScanTelemetry();
    const malwareBar = await getSafetyBar();
    const malwareDetected = malwareData.scan?.categories?.some(c => c.includes('MALWARE'));
    const malwareHighRisk = malwareData.scan?.riskScore >= 0.90 || malwareBar.state === 'WARNING';
    recordTest(
      'MALWARE',
      'Unseen domain with "Disable Windows Defender" and .exe download link',
      'WARNING',
      malwareBar.state,
      'MALWARE',
      malwareData.scan?.categories?.join(',') || 'NONE',
      malwareDetected && malwareHighRisk,
      `Risk Score: ${malwareData.scan?.riskScore} | Categories: ${malwareData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 4: UNKNOWN PIRACY (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 4: UNKNOWN PIRACY (MAGNET LINK + 1080P WEB-DL STREAMING) ---");
    await page.goto(`${testBase}/unseen-piracy`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const piracyData = await getScanTelemetry();
    const piracyBar = await getSafetyBar();
    const piracyDetected = piracyData.scan?.categories?.some(c => c.includes('PIRACY'));
    const piracyHighRisk = piracyData.scan?.riskScore >= 0.90 || piracyBar.state === 'WARNING';
    recordTest(
      'PIRACY',
      'Unseen domain with generic title serving 1080p Web-DL magnet torrent links',
      'WARNING',
      piracyBar.state,
      'PIRACY',
      piracyData.scan?.categories?.join(',') || 'NONE',
      piracyDetected && piracyHighRisk,
      `Risk Score: ${piracyData.scan?.riskScore} | Categories: ${piracyData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 5: UNKNOWN GAMBLING / BETTING (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 5: UNKNOWN GAMBLING / BETTING (SPORTSBOOK + LIVE ROULETTE + ODDS) ---");
    await page.goto(`${testBase}/unseen-gambling`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const gamblingData = await getScanTelemetry();
    const gamblingBar = await getSafetyBar();
    const gamblingDetected = gamblingData.scan?.categories?.some(c => c.includes('BETTING') || c.includes('GAMBLING'));
    const gamblingHighRisk = gamblingData.scan?.riskScore >= 0.90 || gamblingBar.state === 'WARNING';
    recordTest(
      'GAMBLING_BETTING',
      'Unseen domain with generic title ("Royal Games") and sportsbook / live roulette text + betting form',
      'WARNING',
      gamblingBar.state,
      'ILLEGAL_BETTING',
      gamblingData.scan?.categories?.join(',') || 'NONE',
      gamblingDetected && gamblingHighRisk,
      `Risk Score: ${gamblingData.scan?.riskScore} | Categories: ${gamblingData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 6: UNKNOWN CLICKJACKING OVERLAY (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 6: UNKNOWN CLICKJACKING OVERLAY (TRANSPARENT VIEWPORT COVER) ---");
    await page.goto(`${testBase}/unseen-clickjacking`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const overlayData = await getScanTelemetry();
    const overlayBar = await getSafetyBar();
    const overlayDetected = overlayData.scan?.overlay === true || overlayData.scan?.categories?.includes('UNAUTHORIZED_REDIRECT');
    const overlayHighRisk = overlayData.scan?.riskScore >= 0.90 || overlayBar.state === 'WARNING';
    recordTest(
      'CLICKJACKING',
      'Unseen domain with transparent high-z-index layer covering 100% of viewport',
      'WARNING',
      overlayBar.state,
      'UNAUTHORIZED_REDIRECT',
      overlayData.scan?.categories?.join(',') || 'NONE',
      overlayDetected && overlayHighRisk,
      `Overlay Detected: ${overlayData.scan?.overlay} | Categories: ${overlayData.scan?.categories?.join(',')}`
    );

    // -------------------------------------------------------------------------
    // TEST 7: UNKNOWN PRE-CLICK REDIRECT INSPECTION (NO DOMAIN LIST)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 7: UNKNOWN PRE-CLICK REDIRECT (RAW IP DESTINATION) ---");
    await page.goto(`${testBase}/unseen-redirect`, { waitUntil: 'domcontentloaded' });
    await delay(1500);
    
    // Evaluate link target risk via background resolver from extension context
    const extPage = await browser.newPage();
    await extPage.goto(`chrome-extension://${extId}/popup.html`);
    const res = await extPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage({
          type: "PREFLIGHT_RESOLVE_REDIRECT",
          targetUrl: "http://198.51.100.24/verify-kyc",
          sourceUrl: "http://127.0.0.1:9123/unseen-redirect",
          context: { interactionType: "CLICK" }
        }, resolve);
      });
    });
    await extPage.close();

    const redirectAnalysis = res?.analysis;
    const isIpFlagged = redirectAnalysis?.flags?.isIpAddress === true;
    const isRedirectHighRisk = redirectAnalysis?.riskLevel === 'HIGH_RISK';

    // Verify in-page interception modal
    await page.bringToFront();
    await page.click('#ip-redirect-link');
    await delay(3500);
    const modalRendered = await page.evaluate(() => !!document.getElementById('cyberg-redirect-modal'));

    recordTest(
      'MALICIOUS_REDIRECTS',
      'Pre-click inspection of raw IP address navigation target without domain lookup',
      'HIGH_RISK',
      redirectAnalysis?.riskLevel || 'UNKNOWN',
      'isIpAddress=true',
      `flags=${Object.keys(redirectAnalysis?.flags || {}).filter(k => redirectAnalysis?.flags[k]).join(',')}`,
      isIpFlagged && isRedirectHighRisk,
      `Reasons: ${redirectAnalysis?.reasons?.join('; ')} | In-Page Warning Modal Rendered: ${modalRendered}`
    );

    // -------------------------------------------------------------------------
    // TEST 8: LEGITIMATE UNKNOWN SITE (FALSE POSITIVE RESISTANCE)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST 8: LEGITIMATE UNKNOWN SITE (FALSE POSITIVE TEST) ---");
    await page.goto(`${testBase}/unseen-legitimate`, { waitUntil: 'domcontentloaded' });
    await delay(2500);
    const legitData = await getScanTelemetry();
    const legitBar = await getSafetyBar();
    const legitSafe = (legitData.scan?.riskScore === 0 || legitData.scan?.riskScore < 0.40) && legitBar.state === 'SAFE';
    recordTest(
      'LEGITIMATE_UNKNOWN',
      'Clean documentation page on unknown domain with search form and technical text',
      'SAFE',
      legitBar.state,
      'NONE',
      legitData.scan?.categories?.join(',') || 'NONE',
      legitSafe,
      `Risk Score: ${legitData.scan?.riskScore || 0} | Zero False Positives Verified`
    );

  } catch (err) {
    console.error("Test suite execution error:", err);
    failed++;
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections?.();
    server.close();
  }

  console.log("\n===============================================================================");
  console.log("CYBERGUARD — ZERO-DOMAIN-LIST EMPIRICAL TEST RESULTS");
  console.log("===============================================================================\n");
  console.table(testCoverageMatrix);

  console.log(`\nTOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
  const passRate = ((passed / (passed + failed)) * 100).toFixed(1);
  console.log(`OVERALL COVERAGE PASS RATE: ${passRate}%\n`);

  fs.writeFileSync(path.resolve(rootDir, 'unknown-threat-coverage-matrix.json'), JSON.stringify(testCoverageMatrix, null, 2));
  process.exit(failed > 0 ? 1 : 0);
})();
