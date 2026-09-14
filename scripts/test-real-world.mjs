import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, '../apps/extension/dist');

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

(async () => {
  console.log("Launching browser with extension...");
  const browser = await puppeteer.launch({
    headless: false, // Extension testing requires headful or new headless mode
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--window-size=1280,800'
    ]
  });

  try {
    // TEST 1: REAL WEBSITE
    console.log("\n--- TEST 1: REAL WEBSITE ---");
    const page1 = await browser.newPage();
    await page1.goto('https://rajabets7.com/signup-en/', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => console.log("Navigation timeout, but continuing..."));
    console.log("Navigated to rajabets7.com.");
    const pageText = await page1.evaluate(() => document.body.innerText.substring(0, 500));
    console.log("Page Text:", pageText);
    
    // Wait for extension to do its thing
    await delay(3000);
    // Check if safety bar is injected
    const safetyBarHtml = await page1.evaluate(() => {
      const el = document.getElementById('cyberguard-safety-bar-root');
      return el ? el.innerHTML : null;
    });
    console.log("Safety Bar Injected:", !!safetyBarHtml);
    if (safetyBarHtml) {
      if (safetyBarHtml.includes("REPORTED")) console.log("State: REPORTED");
      else if (safetyBarHtml.includes("THREAT SUSPECTED")) console.log("State: WARNING");
      else if (safetyBarHtml.includes("Protected")) console.log("State: SAFE");
      else console.log("State: SCANNING");
    }

    // Wait a bit for the async webhook to finish (Next.js is running, N8N is running)
    // 30 seconds for Ollama
    console.log("Waiting 35s for AI analysis pipeline to complete...");
    await delay(35000);

    // Fetch the latest incident from DB
    const res = await fetch("http://localhost:3000/api/incidents");
    const incidents = await res.json();
    const rajabetsIncident = incidents.find(i => i.url.includes("rajabets"));
    if (rajabetsIncident) {
      console.log(`Incident ID: ${rajabetsIncident.id}`);
      console.log(`Final Decision: ${rajabetsIncident.category} (${rajabetsIncident.severity}) - Confidence: ${rajabetsIncident.confidence}`);
      console.log(`Rule Detection Reasons: ${rajabetsIncident.detectionReason}`);
      console.log(`AI Vision Status: ${rajabetsIncident.aiAnalysisStatus}`);
      console.log(`AI Vision Response (from complaints/payload):`);
      if (rajabetsIncident.complaints && rajabetsIncident.complaints[0]) {
         const payload = rajabetsIncident.complaints[0].payload;
         console.log(payload.aiAnalysis);
      }
    } else {
      console.log("Failed to find Rajabets incident in database!");
    }

    // TEST 2: SAFE WEBSITE
    console.log("\n--- TEST 2: SAFE WEBSITE ---");
    const page2 = await browser.newPage();
    await page2.goto('https://www.google.com/', { waitUntil: 'networkidle2' });
    await delay(2000);
    const googleHtml = await page2.evaluate(() => {
      const el = document.getElementById('cyberguard-safety-bar-root');
      return el ? el.innerHTML : null;
    });
    console.log("Safety Bar on Google:", !!googleHtml);
    if (googleHtml) {
      if (googleHtml.includes("REPORTED")) console.log("State: REPORTED");
      else if (googleHtml.includes("Protected")) console.log("State: SAFE");
    }

    // TEST 3: MANUAL TAB SWITCH
    console.log("\n--- TEST 3: MANUAL TAB SWITCH ---");
    console.log("Switching to Rajabets tab...");
    await page1.bringToFront();
    await delay(2000);
    console.log("Switching to Google tab...");
    await page2.bringToFront();
    await delay(2000);
    const googleHtmlAfterSwitch = await page2.evaluate(() => {
      const el = document.getElementById('cyberguard-safety-bar-root');
      return el ? el.innerHTML : null;
    });
    console.log("Safety Bar on Google after tab switch contains UNAUTHORIZED REDIRECT:", googleHtmlAfterSwitch?.includes("UNAUTHORIZED REDIRECT"));
    
    // TEST 4 & 5: REAL NAVIGATION & REDIRECT DEMO
    console.log("\n--- TEST 4 & 5: REAL NAVIGATION & UNAUTHORIZED REDIRECT DEMO ---");
    const page3 = await browser.newPage();
    await page3.goto('http://localhost:3000/demo/redirect', { waitUntil: 'networkidle0' });
    console.log("Navigated to demo redirect.");
    await delay(3000);
    const redirectHtml = await page3.evaluate(() => {
      const el = document.getElementById('cyberguard-safety-bar-root');
      return el ? el.innerHTML : null;
    });
    console.log("Safety Bar on Redirect Demo:", !!redirectHtml);
    if (redirectHtml?.includes("UNAUTHORIZED REDIRECT")) {
      console.log("State: UNAUTHORIZED REDIRECT DETECTED");
    }

    console.log("\n--- FINISHED ---");
  } catch (err) {
    console.error(err);
  } finally {
    await browser.close();
  }
})();
