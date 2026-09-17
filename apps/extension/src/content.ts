import type { RedirectRiskAnalysis, RedirectHop } from "../../../packages/shared/src/index";

// If on cybercrime.gov.in, run in passive mode (handled by ncrp-autofill.js)
const curHost = window.location.hostname.toLowerCase();
if (curHost.includes("cybercrime.gov.in")) {
  console.log("[CG-TRACE][PASSIVE_MODE] Content script passive on:", curHost);
  const leftoverRoot = document.getElementById("cyberguard-safety-bar-root");
  if (leftoverRoot) leftoverRoot.remove();
  const leftoverModal = document.getElementById("cyberg-modal");
  if (leftoverModal) leftoverModal.remove();
  const leftoverRModal = document.getElementById("cyberg-redirect-modal");
  if (leftoverRModal) leftoverRModal.remove();
} else {
  // Clean up any stale elements from previous versions
  const prevRoot = document.getElementById("cyberguard-safety-bar-root");
  if (prevRoot) prevRoot.remove();
  const prevModal = document.getElementById("cyberg-modal");
  if (prevModal) prevModal.remove();
  const prevRModal = document.getElementById("cyberg-redirect-modal");
  if (prevRModal) prevRModal.remove();
  const prevToast = document.getElementById("cyberg-toast");
  if (prevToast) prevToast.remove();

  // Session-scoped allowlist for user-approved overrides
  const sessionAllowedUrls = new Set<string>();

  // Communication state from MAIN-world interceptor
  let lastDynamicIntent: { type: string; url: string; timestamp: number; details?: any } | null = null;
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "CYBERSHIELD_MAIN_WORLD") return;
    const { type, payload } = event.data;
    if (type === "NAV_INTENT") {
      if (payload.targetUrl) {
        lastDynamicIntent = {
          type: payload.intent || "JS_NAV",
          url: payload.targetUrl,
          timestamp: Date.now(),
          details: payload
        };
      }
    } else if (type === "DYNAMIC_JS_DETECTED") {
      if (payload.decoded) {
        lastDynamicIntent = {
          type: "OBFUSCATED_ATOB",
          url: payload.decoded,
          timestamp: Date.now(),
          details: payload
        };
      }
    }
  });

  (window as any).__CYBERSHIELD_LOADED__ = Date.now();
  let currentDocumentId = "doc_" + Math.random().toString(36).substring(2, 10);
  let isMinimized = false;
  let isTabMonitoringActive = false;

  // Cached threat details for the Details modal
  let latestDetectedResult: any = null;
  let latestDetectedState: string = "UNKNOWN";
  let latestDetectedCategory: string = "UNKNOWN";

  let hydrationTimeouts: any[] = [];
  function clearPendingTimeouts() {
    hydrationTimeouts.forEach(t => clearTimeout(t));
    hydrationTimeouts = [];
  }

  function scheduleHydrationScans() {
    clearPendingTimeouts();
    if (!isTabMonitoringActive) return;
    hydrationTimeouts.push(setTimeout(() => { if (isTabMonitoringActive) captureAndSendContent(true); }, 1000));
    hydrationTimeouts.push(setTimeout(() => { if (isTabMonitoringActive) captureAndSendContent(true); }, 3000));
    hydrationTimeouts.push(setTimeout(() => { if (isTabMonitoringActive) captureAndSendContent(true); }, 6000));
  }

  function isTabCurrentlyActive(): boolean {
    return document.visibilityState === "visible" && !document.hidden;
  }

  function deactivateTabUI() {
    try {
      document.documentElement.removeAttribute("data-cybershield-active");
    } catch {}
    const container = document.getElementById("cyberguard-safety-bar-root");
    if (container) {
      container.remove();
    }
    const modal = document.getElementById("cyberg-modal");
    if (modal) {
      modal.remove();
    }
    const rModal = document.getElementById("cyberg-redirect-modal");
    if (rModal) {
      rModal.remove();
    }
  }

  function activateTabUI() {
    if (isTabCurrentlyActive() && isTabMonitoringActive) {
      try {
        document.documentElement.setAttribute("data-cybershield-active", "true");
      } catch {}
    } else {
      deactivateTabUI();
    }
  }

  function pauseMonitoring() {
    console.log("[CONTENT_MONITORING_PAUSED]");
    isTabMonitoringActive = false;
    clearPendingTimeouts();
    pauseObserver();
    deactivateTabUI();
  }

  function resumeMonitoring(riskState?: string, result?: any, referenceId?: string, msg?: any) {
    console.log("[CONTENT_MONITORING_RESUMED]");
    isTabMonitoringActive = true;
    resumeObserver();
    activateTabUI();
    if (riskState) {
      renderSafetyBar(riskState, result, referenceId, msg);
    }
    scheduleHydrationScans();
    captureAndSendContent(true);
  }

  // Request initial state from service worker
  chrome.runtime.sendMessage({ type: "REQUEST_STATE" });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || document.hidden) {
      pauseMonitoring();
    } else {
      // Check with service worker if this tab is the active monitored tab
      chrome.runtime.sendMessage({ type: "REQUEST_STATE" });
    }
  });

  window.addEventListener("pagehide", () => {
    pauseMonitoring();
  });

function sendContentEvent(eventType: string, context: any = {}, triggerScan: boolean = false, confidence: number = 1.0) {
  // CRITICAL: An inactive tab must NEVER send threat events or trigger scans
  if (!isTabCurrentlyActive()) {
    return;
  }

  chrome.runtime.sendMessage({
    type: "CONTENT_EVENT",
    eventType,
    documentId: currentDocumentId,
    pageTitle: document.title,
    pageText: document.body ? document.body.innerText.slice(0, 20000) : "",
    context,
    triggerScan: isTabCurrentlyActive() && triggerScan,
    confidence
  });
}

// SPA Content Hydration Sensor
// Send initial content, then rescan at 3000ms and 6000ms, and on major DOM changes
function captureAndSendContent(triggerScan = false) {
  if (!isTabCurrentlyActive()) return;

  chrome.storage.local.get(["userIdentity", "isOnboarded"], (data) => {
    if (!data.userIdentity || !data.userIdentity.email || !data.isOnboarded || !isTabCurrentlyActive()) {
      return;
    }
    const currentUrl = window.location.href.toLowerCase();
    const hostname = window.location.hostname.toLowerCase();
    const isSearchEngine = hostname.includes("google.") || hostname.includes("bing.com") || hostname.includes("duckduckgo.") || hostname.includes("yahoo.com");

    // --- DEMO TRIGGERS ---
    if (currentUrl.includes('/demo/betting')) {
      sendContentEvent("DEMO_TRIGGER", { type: "ILLEGAL_BETTING" }, true, 1.0);
    } else if (currentUrl.includes('/demo/scam') || currentUrl.includes('/demo/phishing')) {
      sendContentEvent("DEMO_TRIGGER", { type: "PHISHING_SCAM" }, true, 1.0);
    } else if (currentUrl.includes('/demo/inappropriate')) {
      sendContentEvent("DEMO_TRIGGER", { type: "INAPPROPRIATE_CONTENT" }, true, 1.0);
    } else if (currentUrl.includes('/demo/malware')) {
      sendContentEvent("DEMO_TRIGGER", { type: "MALWARE_DISTRIBUTION" }, true, 1.0);
    } else if (currentUrl.includes('/demo/pre-click-redirect') || currentUrl.includes('/demo/redirect') || currentUrl.includes('pre%20click%20redirect')) {
      sendContentEvent("DEMO_TRIGGER", { type: "UNAUTHORIZED_REDIRECT" }, true, 1.0);
    }

    // --- COMPREHENSIVE LOCAL THREAT SCANNING ---
    if (!isSearchEngine) {
      const pageText = (document.body?.innerText || "").toLowerCase();
      const pageTitle = (document.title || "").toLowerCase();

      // 1. SUSPICIOUS TLD DETECTION
      const SUSPICIOUS_TLDS = [".qpon", ".xyz", ".top", ".buzz", ".click", ".loan", ".work", ".gq", ".ml", ".cf", ".tk", ".ga", ".cam", ".icu", ".monster", ".rest", ".fit", ".surf", ".bond", ".cyou", ".sbs", ".cfd", ".fun", ".quest"];
      const hasSuspiciousTLD = SUSPICIOUS_TLDS.some(tld => hostname.endsWith(tld));

      // 2. FAKE DOWNLOAD / INSTALL BUTTON DETECTION (Malware / Trojan)
      let hasFakeInstallPrompt = false;
      const installPatterns = /\b(install|download now|update now|download free|click here to download|run scan|install now|update required|install extension|install app|install plugin|download apk|install apk|free download)\b/i;
      document.querySelectorAll("a, button, [role='button'], [onclick]").forEach(el => {
        const txt = (el.textContent || "").trim();
        if (installPatterns.test(txt) && txt.length < 80) {
          hasFakeInstallPrompt = true;
        }
      });

      // 3. FAKE VIDEO PLAYER / STREAMING SCAM DETECTION
      const hasFakeVideoPlayer = Boolean(
        (pageText.includes("continue watching") || pageText.includes("to continue playback") || pageText.includes("safe mode") || pageText.includes("codec required") || pageText.includes("player update")) &&
        (hasFakeInstallPrompt || document.querySelectorAll("video, [class*='player']").length > 0)
      );

      // 4. PHISHING / CREDENTIAL THEFT DETECTION
      const phishingPatterns = /\b(verify your account|your account has been suspended|confirm your identity|update your payment|unusual login attempt|security alert|account locked|reset your password now|confirm billing|verify email address|re-enter your password|your session has expired|unauthorized access detected)\b/i;
      const hasPhishingContent = phishingPatterns.test(pageText) || phishingPatterns.test(pageTitle);
      const hasPasswordFields = document.querySelectorAll("input[type='password']").length > 0;
      const isPhishing = hasPhishingContent && (hasPasswordFields || hasSuspiciousTLD);

      // 5. OBFUSCATED URL DETECTION
      const urlLen = window.location.href.length;
      const hasObfuscatedUrl = urlLen > 300 || /[a-zA-Z0-9]{40,}/.test(window.location.search) || /[a-zA-Z0-9]{40,}/.test(window.location.pathname);

      // 6. SCAM SITE DETECTION (lottery, crypto, prize, tech support)
      const scamPatterns = /\b(you have won|congratulations.*winner|claim your prize|bitcoin giveaway|double your (crypto|bitcoin|money)|limited time offer|exclusive reward|free gift card|you've been selected|lucky visitor|spin the wheel|claim bonus|free iphone|free samsung)\b/i;
      const techScamPatterns = /\b(your (computer|device|pc|system) (is|has been) (infected|hacked|compromised|at risk)|trojan detected|virus found|malware detected|call .{0,5}(microsoft|apple|tech) support|windows defender alert|immediate action required|firewall alert|spyware alert|your data is at risk)\b/i;
      const hasScamContent = scamPatterns.test(pageText) || scamPatterns.test(pageTitle);
      const hasTechScam = techScamPatterns.test(pageText) || techScamPatterns.test(pageTitle);

      // 7. ADULT CONTENT DETECTION
      const adultPatterns = /\b(porn|xxx|hentai|onlyfans|chaturbate|xvideos|pornhub|xnxx|brazzers|xhamster|redtube|youporn|cam\s?girl|live\s?sex|escort service|adult dating|nsfw content)\b/i;
      const hasAdultContent = adultPatterns.test(pageText) || adultPatterns.test(pageTitle) || adultPatterns.test(hostname);

      // 8. BETTING PLATFORM DETECTION
      const BETTING_DOMAIN_REGEX = /(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|satta|matka|sportsbook|bookmaker|poker|slots|jackpot|roulette|aviator|rummy|winzo|daman|91club|1xbet|bet365|stake|parimatch|dafabet|melbet|mostbet|fairplay|lotus365|sky247|1win|22bet|linebet|megapari|pinup|cricbet|playinexch|casinoclub|win55|bcgame|bc-game|888casino|paddypower|ladbrokes|bwin|unibet|williamhill|betonline|bovada|draftkings|fanduel|betmgm)([-.\/]|$)/i;
      const BETTING_PATH_REGEX = /(^\/|\/)(casino|sportsbook|sports-betting|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction)(\/|$)/i;
      const BETTING_TEXT_REGEX = /\b(bet and win|sports betting|online casino|live casino|place a bet|place bets|satta matka|kalyan matka|satta king|live roulette|slot machine|color prediction game|dragon vs tiger|aviator game|aviator crash|win real cash|play for real money|deposit cash|instant withdrawal|betting odds|bookmaker|online betting|casino bonus|welcome bonus|free spins)\b/i;

      let hasMaliciousLinks = false;
      document.querySelectorAll("a[href], button, [data-href], [data-url], [data-target], [onclick]").forEach(el => {
        const href = (((el as HTMLAnchorElement).href) || el.getAttribute("data-href") || el.getAttribute("data-url") || el.getAttribute("onclick") || "").toLowerCase();
        if (BETTING_DOMAIN_REGEX.test(href) || href.endsWith(".bet") || href.endsWith(".casino")) {
          hasMaliciousLinks = true;
        }
      });

      const isBettingPlatform = 
        hasMaliciousLinks ||
        BETTING_DOMAIN_REGEX.test(hostname) || 
        hostname.endsWith(".bet") || 
        hostname.endsWith(".casino") || 
        hostname.endsWith(".gambling") ||
        BETTING_PATH_REGEX.test(window.location.pathname) ||
        BETTING_TEXT_REGEX.test(pageText) ||
        BETTING_TEXT_REGEX.test(pageTitle);

      // --- SEND THREAT EVENTS ---
      if (isBettingPlatform) {
        sendContentEvent("CONTENT_THREAT", { type: "ILLEGAL_BETTING", detail: "Illegal betting or gambling platform/app detected" }, true, 0.98);
      }
      if ((hasFakeInstallPrompt && hasSuspiciousTLD) || hasFakeVideoPlayer || (hasFakeInstallPrompt && hasObfuscatedUrl)) {
        sendContentEvent("CONTENT_THREAT", { type: "MALWARE_DISTRIBUTION", detail: "Fake install/download prompt on suspicious page" }, true, 0.95);
      }
      if (isPhishing) {
        sendContentEvent("CONTENT_THREAT", { type: "PHISHING_SCAM", detail: "Credential harvesting or phishing content" }, true, 0.93);
      }
      if (hasScamContent || hasTechScam) {
        sendContentEvent("CONTENT_THREAT", { type: "PHISHING_SCAM", detail: hasTechScam ? "Fake tech support / virus scam" : "Prize/lottery/crypto scam" }, true, 0.92);
      }
      if (hasAdultContent) {
        sendContentEvent("CONTENT_THREAT", { type: "INAPPROPRIATE_CONTENT", detail: "Adult/explicit content detected" }, true, 0.95);
      }
      if (hasSuspiciousTLD && hasObfuscatedUrl && !hasFakeInstallPrompt && !isPhishing && !hasScamContent) {
        sendContentEvent("CONTENT_THREAT", { type: "SUSPICIOUS_SITE", detail: "Suspicious TLD with obfuscated URL" }, true, 0.80);
      }
    }

    sendContentEvent("DOCUMENT_LOADED", { 
      url: location.href, 
      referrer: document.referrer 
    }, triggerScan);
  });
}

// Listen for authentication or onboarding completion in storage and immediately capture content if active
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.isOnboarded || changes.userIdentity || changes.monitoringEnabled)) {
    chrome.storage.local.get(["isOnboarded", "userIdentity", "monitoringEnabled"], (d) => {
      if (d.isOnboarded && d.userIdentity?.email && d.monitoringEnabled !== false && isTabMonitoringActive) {
        captureAndSendContent(true);
      }
    });
  }
});

// Real-Time Element & Hover Risk Inspection
let activeHoverTarget: HTMLElement | null = null;
let lastMouseOver = 0;

function inspectElementRisk(el: HTMLElement): { isRisky: boolean; title: string; sub: string; targetUrl?: string } {
  const isOverlay = el.getAttribute("data-transparent-overlay") === "true" || el.id === "test-invisible-overlay";
  if (isOverlay) {
    return {
      isRisky: true,
      title: "⛔ DO NOT CLICK: Invisible Clickjack Overlay!",
      sub: "A transparent overlay layer is covering this button to hijack clicks."
    };
  }

  const link = el.closest("a, button, [data-href], [data-url], [data-target]") as HTMLElement | null;
  if (!link) return { isRisky: false, title: "", sub: "" };

  const href = (link as HTMLAnchorElement).href || link.getAttribute("data-href") || link.getAttribute("data-url") || link.getAttribute("onclick") || "";
  const lower = href.toLowerCase();
  const isDemoPage = window.location.pathname.startsWith("/demo/") || window.location.href.includes("pre-click-redirect");

  if (lower.includes("/api/test/redirect") || lower.includes("type=multihop") || lower.includes("type=downgrade") || lower.includes("type=ip") || lower.includes("type=scam") || lower.includes("type=punycode") || lower.includes("type=circular")) {
    return {
      isRisky: true,
      title: "⛔ DO NOT CLICK THIS BUTTON!",
      sub: `Trap Link Detected: ${href} (Multi-hop redirection chain)`,
      targetUrl: href
    };
  }

  if (lower.includes("verify-kyc") || lower.includes("bank-secure") || (lower.includes("xn--") && !lower.includes("google.com")) || lower.includes("192.168.")) {
    return {
      isRisky: true,
      title: "⛔ DO NOT CLICK THIS LINK!",
      sub: `High-Risk Phishing / Scam Destination: ${href}`,
      targetUrl: href
    };
  }

  if (/(^|\.)(1xbet|bet365|betway|dafabet|melbet|mostbet|parimatch|cricbet)\./i.test(lower) || lower.endsWith(".bet") || lower.endsWith(".casino")) {
    return {
      isRisky: true,
      title: "⛔ DO NOT CLICK: Prohibited Betting Platform!",
      sub: `Links to illegal gambling activity: ${href}`,
      targetUrl: href
    };
  }

  if (isDemoPage) {
    const text = (link.innerText || "").toLowerCase();
    if (text.includes("3-hop") || text.includes("downgrade") || text.includes("scam") || text.includes("punycode") || text.includes("atob") || text.includes("location.assign") || text.includes("ip redirect")) {
      return {
        isRisky: true,
        title: "⛔ DO NOT CLICK THIS BUTTON!",
        sub: `Deceptive Redirection Trap: ${link.innerText.trim()}`,
        targetUrl: href
      };
    }
  }

  return { isRisky: false, title: "", sub: "", targetUrl: href };
}

document.addEventListener("mouseover", (e) => {
  const target = e.target as HTMLElement;
  if (!target || target.closest("#cyberguard-safety-bar-root, #cyberg-modal, #cyberg-toast, #cyberg-redirect-modal")) return;

  const now = Date.now();
  if (now - lastMouseOver < 60) return;
  lastMouseOver = now;

  // 1. Inspect for dangerous trap links / buttons
  const risk = inspectElementRisk(target);
  if (risk.isRisky) {
    if (activeHoverTarget && activeHoverTarget !== target) {
      activeHoverTarget.style.outline = "";
      activeHoverTarget.style.boxShadow = "";
    }
    const linkEl = (target.closest("a, button, [data-href], #test-invisible-overlay") as HTMLElement) || target;
    activeHoverTarget = linkEl;
    linkEl.style.outline = "3px dashed #ef4444";
    linkEl.style.outlineOffset = "3px";
    linkEl.style.boxShadow = "0 0 25px rgba(239, 68, 68, 0.85)";
    linkEl.style.transition = "all 0.15s ease";

    renderSafetyBar(
      "WARNING",
      { category: "UNAUTHORIZED_REDIRECT", confidence: 0.98 },
      undefined,
      {
        customTitle: risk.title,
        customSub: risk.sub,
        customBarClass: "cg-bar-warning"
      }
    );
    return;
  }

  // 2. Large transparent viewport overlay detection
  if (target && target.tagName === 'DIV') {
    const style = window.getComputedStyle(target);
    const rect = target.getBoundingClientRect();
    const isOverlay = rect.width > window.innerWidth * 0.7 && rect.height > window.innerHeight * 0.7;
    const isTransparent = style.opacity === "0" || style.opacity === "0.01" || style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent";
    
    if (isOverlay && isTransparent && style.zIndex && parseInt(style.zIndex, 10) > 100) {
      sendContentEvent("PRE_INTERACTION", {
        warning: "Invisible overlay detected covering viewport",
        tag: target.tagName,
        classes: target.className
      }, false, 0.9);

      renderSafetyBar(
        "WARNING",
        { category: "UNAUTHORIZED_REDIRECT", confidence: 0.98 },
        undefined,
        {
          customTitle: "⛔ DO NOT CLICK ANYWHERE!",
          customSub: "Invisible Clickjack Overlay covering viewport. Clicks will be intercepted!",
          customBarClass: "cg-bar-warning"
        }
      );
    }
  }
}, true);

document.addEventListener("mouseout", (e) => {
  const target = e.target as HTMLElement;
  if (activeHoverTarget && (target === activeHoverTarget || target.contains(activeHoverTarget))) {
    activeHoverTarget.style.outline = "";
    activeHoverTarget.style.outlineOffset = "";
    activeHoverTarget.style.boxShadow = "";
    activeHoverTarget = null;
    renderSafetyBar("WARNING", { category: "UNAUTHORIZED_REDIRECT", confidence: 0.98 });
  }
}, true);

// User Intent & Click Tracking
document.addEventListener("mousedown", (e) => {
  const target = e.target as HTMLElement;
  if (!target || target.closest("#cyberguard-safety-bar-root, #cyberg-modal, #cyberg-toast")) return;

  const closestLink = target.closest("a, button");
  
  if (closestLink) {
    const href = (closestLink as HTMLAnchorElement).href || "";
    const visibleText = (closestLink as HTMLElement).innerText?.trim().substring(0, 100) || "";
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

function detectClickOverlay(e: MouseEvent): { isOverlay: boolean; overlayEl?: HTMLElement } {
  try {
    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    if (!elements || elements.length < 2) return { isOverlay: false };
    const topEl = elements[0] as HTMLElement;
    if (!topEl || topEl.closest("#cyberguard-safety-bar-root, #cyberg-modal, #cyberg-toast, #cyberg-redirect-modal")) {
      return { isOverlay: false };
    }
    const style = window.getComputedStyle(topEl);
    const opacity = parseFloat(style.opacity || "1");
    const isTransparent = opacity < 0.1 || style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent";
    const isFixedOrAbs = style.position === "fixed" || style.position === "absolute";
    const rect = topEl.getBoundingClientRect();
    const isLarge = rect.width > window.innerWidth * 0.4 && rect.height > window.innerHeight * 0.4;
    const zIndex = parseInt(style.zIndex, 10) || 0;

    if ((isTransparent && isFixedOrAbs && (isLarge || zIndex > 50)) || (topEl.getAttribute("data-transparent-overlay") === "true") || (topEl.id === "test-invisible-overlay")) {
      return { isOverlay: true, overlayEl: topEl };
    }
  } catch {}
  return { isOverlay: false };
}

function extractDestinationUrl(target: HTMLElement): { url: string | null; isObfuscated?: boolean; isJsAction?: boolean; targetAttr?: string } {
  const link = target.closest("a, area") as HTMLAnchorElement | null;
  if (link) {
    const rawHref = link.getAttribute("href") || "";
    if (rawHref && !rawHref.startsWith("#") && !rawHref.startsWith("javascript:void") && rawHref !== "") {
      try {
        const resolved = new URL(link.href, window.location.href).href;
        return { url: resolved, targetAttr: link.target };
      } catch {}
    }
  }

  const dataEl = target.closest("[data-href], [data-url], [data-target]") as HTMLElement | null;
  if (dataEl) {
    const u = dataEl.getAttribute("data-href") || dataEl.getAttribute("data-url") || dataEl.getAttribute("data-target");
    if (u) {
      try {
        const resolved = new URL(u, window.location.href).href;
        return { url: resolved, isJsAction: true };
      } catch {}
    }
  }

  // Check inline onclick
  const inlineClickEl = target.closest("[onclick]") as HTMLElement | null;
  if (inlineClickEl) {
    const onclickCode = inlineClickEl.getAttribute("onclick") || "";
    const urlMatch = onclickCode.match(/https?:\/\/[^\s'"\)\`]+/i);
    if (urlMatch) {
      return { url: urlMatch[0], isJsAction: true };
    }
  }

  // Check recent dynamic intent (e.g. atob or window.open triggered within last 1200ms)
  if (lastDynamicIntent && (Date.now() - lastDynamicIntent.timestamp < 1200)) {
    try {
      const resolved = new URL(lastDynamicIntent.url, window.location.href).href;
      return {
        url: resolved,
        isObfuscated: lastDynamicIntent.type === "OBFUSCATED_ATOB",
        isJsAction: true,
        targetAttr: lastDynamicIntent.details?.targetWindow
      };
    } catch {}
  }

  return { url: null };
}

function renderRedirectWarningModal(analysis: RedirectRiskAnalysis, originalUrl: string, linkTarget?: string) {
  const existingModal = document.getElementById("cyberg-redirect-modal");
  if (existingModal) existingModal.remove();

  const isHighRisk = analysis.riskLevel === "HIGH_RISK";
  const cardClass = isHighRisk ? "cg-rmodal-card" : "cg-rmodal-card cg-rmodal-suspicious";
  const iconEmoji = isHighRisk ? "🚨" : "⚠️";
  const badgeTag = isHighRisk ? "High Risk Redirect Detected" : "Suspicious Navigation Chain";
  const modalTitle = isHighRisk
    ? "Malicious or High-Risk Redirection Blocked"
    : "Suspicious Multi-Hop Redirection Warning";

  let chainHtml = "";
  if (analysis.chain && analysis.chain.length > 0) {
    analysis.chain.forEach((hop, idx) => {
      const isLast = idx === analysis.chain.length - 1;
      const stepNum = idx + 1;
      const statusBadge = hop.status ? `<span class="cg-rhop-badge cg-rhop-badge-redirect">${hop.status}</span>` : "";
      const lockIcon = hop.isHttps ? "🔒" : "⚠️ HTTP";
      const finalBadge = isLast ? `<span class="cg-rhop-badge cg-rhop-badge-final">Destination</span>` : "";

      chainHtml += `
        <div class="cg-rhop-item">
          <span class="cg-rhop-step">Hop ${stepNum}</span>
          <span style="font-size:12px;">${lockIcon}</span>
          ${statusBadge}
          ${finalBadge}
          <span class="cg-rhop-url" title="${hop.url}">${hop.domain || hop.url}</span>
        </div>
      `;

      if (!isLast) {
        chainHtml += `<div class="cg-rhop-arrow">↓</div>`;
      }
    });
  } else {
    chainHtml = `
      <div class="cg-rhop-item">
        <span class="cg-rhop-step">Target</span>
        <span class="cg-rhop-url">${analysis.finalUrl}</span>
      </div>
    `;
  }

  const reasonsHtml = analysis.reasons.map(r => `<li>${r}</li>`).join("");

  const modalEl = document.createElement("div");
  modalEl.id = "cyberg-redirect-modal";
  modalEl.innerHTML = `
    <div class="${cardClass}">
      <div class="cg-rmodal-header">
        <div class="cg-rmodal-icon-badge">${iconEmoji}</div>
        <div class="cg-rmodal-head-text">
          <span class="cg-rmodal-tag">${badgeTag}</span>
          <h2 class="cg-rmodal-title">${modalTitle}</h2>
          <p class="cg-rmodal-subtitle">CyberGuard preflight scanner intercepted this navigation before your browser contacted the destination.</p>
        </div>
      </div>

      <div class="cg-rchain-section">
        <div class="cg-rchain-title">
          <span>🔗 Redirection Chain Flow (${analysis.chain?.length || 1} hops)</span>
        </div>
        <div class="cg-rchain-list">
          ${chainHtml}
        </div>
      </div>

      <div class="cg-rreasons-section">
        <div class="cg-rreasons-title">Risk Factors Identified:</div>
        <ul class="cg-rreasons-list">
          ${reasonsHtml}
        </ul>
      </div>

      <div class="cg-rmodal-actions">
        <button id="cg-btn-report-redirect" class="cg-rmodal-btn cg-rmodal-btn-report">
          <span>📧</span> Report Scam
        </button>
        <button id="cg-btn-proceed-redirect" class="cg-rmodal-btn cg-rmodal-btn-proceed">
          Proceed Anyway (Unsafe) ⚠️
        </button>
        <button id="cg-btn-goback-redirect" class="cg-rmodal-btn cg-rmodal-btn-safe">
          🛡️ Go Back (Recommended)
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modalEl);

  const goBackBtn = modalEl.querySelector("#cg-btn-goback-redirect") as HTMLButtonElement | null;
  const proceedBtn = modalEl.querySelector("#cg-btn-proceed-redirect") as HTMLButtonElement | null;
  const reportBtn = modalEl.querySelector("#cg-btn-report-redirect") as HTMLButtonElement | null;

  if (goBackBtn) {
    goBackBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      modalEl.remove();
      console.log("[CyberShield] User chose Go Back from redirect modal.");
      showToast("🛡️ Cancelled navigation. You remained safely on this page.");
    };
  }

  if (proceedBtn) {
    proceedBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      sessionAllowedUrls.add(originalUrl);
      sessionAllowedUrls.add(analysis.finalUrl);
      modalEl.remove();
      console.log("[CyberShield] User bypassed redirect warning to navigate to:", analysis.finalUrl);
      if (linkTarget === "_blank") {
        window.open(analysis.finalUrl, "_blank");
      } else {
        window.location.href = analysis.finalUrl;
      }
    };
  }
}

// Pre-Click Safety Gate & Click Tracking
document.addEventListener("click", (e: MouseEvent) => {
  const target = e.target as HTMLElement;
  if (!target || target.closest("#cyberguard-safety-bar-root, #cyberg-modal, #cyberg-toast, #cyberg-redirect-modal")) {
    return; // Don't intercept clicks inside extension UI
  }

  // 1. Detect hidden or transparent overlays covering viewport
  const overlayResult = detectClickOverlay(e);

  // 2. Extract destination URL
  let dest = extractDestinationUrl(target);
  let targetUrl = dest.url;

  // If overlay detected and no explicit destination on top element, search underlying elements
  if (overlayResult.isOverlay && !targetUrl) {
    try {
      const elements = document.elementsFromPoint(e.clientX, e.clientY);
      for (let i = 1; i < elements.length; i++) {
        const underlyingDest = extractDestinationUrl(elements[i] as HTMLElement);
        if (underlyingDest.url) {
          dest = underlyingDest;
          targetUrl = underlyingDest.url;
          break;
        }
      }
    } catch {}
  }

  // Send click telemetry event
  sendContentEvent("CLICK", {
    targetUrl: targetUrl || "",
    tag: target.tagName,
    isLink: !!targetUrl,
    hiddenOverlay: overlayResult.isOverlay
  });

  if (!targetUrl) return;

  try {
    const parsed = new URL(targetUrl, window.location.href);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;

    // Same-page hash navigation
    if (parsed.origin === window.location.origin && parsed.pathname === window.location.pathname && parsed.search === window.location.search && parsed.hash) {
      return;
    }

    // Check session allowlist
    if (sessionAllowedUrls.has(targetUrl) || sessionAllowedUrls.has(parsed.href)) {
      console.log("[CyberShield] Destination approved in session allowlist, bypassing gate:", targetUrl);
      return;
    }

    // Determine if preflight resolution is required:
    const isExternal = parsed.origin !== window.location.origin;
    const isRedirectApi = parsed.pathname.includes("/api/test/redirect");
    const isRedirectDemo = parsed.pathname.includes("/demo/pre-click-redirect");
    const hasRedirectParam = /[\?&](redirect|url|target|goto|link|out|r)=/i.test(parsed.search);

    if (!isExternal && !isRedirectApi && !isRedirectDemo && !hasRedirectParam && !overlayResult.isOverlay && !dest.isObfuscated) {
      return; // Safe same-origin navigation without redirect indicators
    }

    // INTERCEPT NAVIGATION!
    e.preventDefault();
    e.stopImmediatePropagation();
    console.log(`[CyberShield] Intercepted navigation pre-click: targetUrl=${targetUrl} overlay=${overlayResult.isOverlay}`);

    showToast("🛡️ CyberGuard: Verifying destination safety...");

    chrome.runtime.sendMessage({
      type: "PREFLIGHT_RESOLVE_REDIRECT",
      targetUrl,
      sourceUrl: window.location.href,
      context: {
        interactionType: "CLICK",
        hiddenOverlay: overlayResult.isOverlay,
        isObfuscatedTarget: dest.isObfuscated,
        isJsAction: dest.isJsAction
      }
    }, (response) => {
      if (chrome.runtime.lastError || !response || !response.analysis) {
        console.warn("[CyberShield] Preflight query fallback:", chrome.runtime.lastError);
        sessionAllowedUrls.add(targetUrl);
        if (dest.targetAttr === "_blank") {
          window.open(targetUrl, "_blank");
        } else {
          window.location.href = targetUrl;
        }
        return;
      }

      const analysis: RedirectRiskAnalysis = response.analysis;
      console.log("[CyberShield] Pre-click risk result:", analysis);

      if (analysis.riskLevel === "SAFE") {
        showToast("✅ Destination verified safe! Navigating...");
        sessionAllowedUrls.add(targetUrl);
        sessionAllowedUrls.add(analysis.finalUrl);
        if (dest.targetAttr === "_blank") {
          window.open(analysis.finalUrl, "_blank");
        } else {
          window.location.href = analysis.finalUrl;
        }
      } else {
        // SUSPICIOUS or HIGH_RISK -> Show warning modal
        renderRedirectWarningModal(analysis, targetUrl, dest.targetAttr);
      }
    });
  } catch (err) {
    console.error("[CyberShield] Error during preflight interception:", err);
  }
}, true);

// DOM Mutation Tracking
let mutationTimeout: any;
let observerActive = false;
const observer = new MutationObserver((mutations) => {
  if (!isTabMonitoringActive) return;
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
      if (isTabMonitoringActive) {
        sendContentEvent("DOM_MUTATION", { reason: "suspicious_ui_injected" }, true);
      }
    }, 1000);
  }
});

function pauseObserver() {
  if (observerActive) {
    try {
      observer.disconnect();
    } catch {}
    observerActive = false;
  }
}

function resumeObserver() {
  if (!observerActive && isTabMonitoringActive) {
    try {
      observer.observe(document, { childList: true, subtree: true });
      observerActive = true;
    } catch {}
  }
}

let latestSessionId = "N/A";
let latestTraces: any[] = [];
let debugMode = false; // Disabled by default so it doesn't show on every page load

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "PING") {
    sendResponse({ pong: true, version: 2, active: isTabCurrentlyActive() });
    return true;
  } else if (message.type === "START_MONITORING") {
    if (document.visibilityState !== "visible" || document.hidden) {
      pauseMonitoring();
      sendResponse({ success: false, reason: "tab_not_visible" });
      return true;
    }
    resumeMonitoring(message.riskState, message.result, message.referenceId, message);
    sendResponse({ success: true });
    return true;
  } else if (message.type === "STOP_MONITORING") {
    pauseMonitoring();
    sendResponse({ success: true });
    return true;
  } else if (message.type === "WINDOW_BLUR") {
    clearPendingTimeouts();
    pauseObserver();
    sendResponse({ success: true });
    return true;
  } else if (message.type === "TRIGGER_CAPTURE") {
    if (isTabCurrentlyActive() && isTabMonitoringActive) {
      captureAndSendContent(true);
    }
    sendResponse({ success: true });
    return true;
  } else if (message.type === "STATE_UPDATE") {
     if (document.visibilityState !== "visible" || document.hidden) {
       return;
     }
     isTabMonitoringActive = true;
     resumeObserver();
     if (message.sessionId) latestSessionId = message.sessionId;
     renderSafetyBarInternal(message.riskState, message.result, message.referenceId, message);
     sendResponse({ success: true });
     return true;
  } else if (message.type === "SHOW_TOAST") {
     showToast(message.message);
     sendResponse({ success: true });
     return true;
  } else if (message.type === "RESULT") {
     if (!isTabCurrentlyActive() || !isTabMonitoringActive) {
       return;
     }
     if (message.sessionId) latestSessionId = message.sessionId;
     renderSafetyBar(message.riskState, message.result, message.reference);
  } else if (message.type === "ERROR") {
     if (isTabMonitoringActive) {
       renderSafetyBar("SAFE", { category: "ANALYSIS_UNAVAILABLE", confidence: 0, signals: [{description: "Analysis Unavailable: " + message.error}] });
     }
  } else if (message.type === "DEBUG_TRACE") {
     latestTraces.push(message);
     if (latestTraces.length > 5) latestTraces.shift();
  }
});

function showToast(messageText: string) {
  console.log("[CG-TRACE][TOAST]", messageText);
}

function renderSafetyBar(state: string, result?: any, referenceId?: string, msg?: any) {
  if (!isTabCurrentlyActive()) return;
  chrome.runtime.sendMessage({
    type: "CONTENT_STATE_UPDATE",
    riskState: state,
    result,
    referenceId,
    msg
  }).catch(() => {});
}

function renderSafetyBarInternal(state: string, result?: any, referenceId?: string, msg?: any) {
  renderSafetyBar(state, result, referenceId, msg);
}
}


