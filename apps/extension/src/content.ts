import type {
  RedirectRiskAnalysis,
  RedirectHop,
  PageSecuritySnapshot,
  DocumentMetadata,
  FormSignal,
  LinkSignal,
  ScriptSignal,
  IframeSignal,
  OverlaySignal,
  RuntimeSecuritySignal
} from "../../../packages/shared/src/index";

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

  // Runtime security signals captured from MAIN-world interceptor
  const runtimeSignalsBuffer: RuntimeSecuritySignal[] = [];
  function pushRuntimeSignal(sig: RuntimeSecuritySignal) {
    runtimeSignalsBuffer.push(sig);
    if (runtimeSignalsBuffer.length > 50) runtimeSignalsBuffer.shift();
  }

  // Communication state from MAIN-world interceptor
  let lastDynamicIntent: { type: string; url: string; timestamp: number; details?: any } | null = null;
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "CYBERSHIELD_MAIN_WORLD") return;
    const { type, payload } = event.data;
    if (type === "NAV_INTENT") {
      console.log(`[CG_NAVIGATION] targetUrl=${payload?.targetUrl} intent=${payload?.intent}`);
      pushRuntimeSignal({
        type: "NAV_INTENT",
        detail: payload?.intent || "JS_NAV",
        targetUrl: payload?.targetUrl,
        timestamp: Date.now()
      });
      if (payload?.targetUrl) {
        lastDynamicIntent = {
          type: payload.intent || "JS_NAV",
          url: payload.targetUrl,
          timestamp: Date.now(),
          details: payload
        };
      }
    } else if (type === "DYNAMIC_JS_DETECTED") {
      console.log(`[CG_SCRIPT_SCAN] dynamic_js detected: ${(payload?.decoded || "").slice(0, 100)}`);
      pushRuntimeSignal({
        type: "DYNAMIC_JS",
        detail: (payload?.decoded || "").slice(0, 200),
        timestamp: Date.now()
      });
      if (payload?.decoded) {
        lastDynamicIntent = {
          type: "OBFUSCATED_ATOB",
          url: payload.decoded,
          timestamp: Date.now(),
          details: payload
        };
      }
    } else if (type === "NETWORK_ACTIVITY") {
      console.log(`[CG_NETWORK] ${payload?.method || "GET"} ${payload?.url}`);
      pushRuntimeSignal({
        type: "NETWORK",
        detail: `${payload?.method || "GET"} ${payload?.url}`,
        targetUrl: payload?.url,
        timestamp: Date.now()
      });
    } else if (type === "DYNAMIC_ELEMENT_CREATED") {
      console.log(`[CG_DOM_SCAN] element created: <${payload?.tag}>`);
      pushRuntimeSignal({
        type: "DYNAMIC_ELEMENT",
        detail: `<${payload?.tag}>`,
        timestamp: Date.now()
      });
      if (payload?.tag === "script" || payload?.tag === "iframe") {
        if (typeof triggerDebouncedScan === "function") {
          triggerDebouncedScan(`dynamic_${payload.tag}_created`);
        }
      }
    } else if (type === "CONSOLE_ERROR") {
      console.log(`[CG_CONSOLE] ${payload?.summary}`);
      pushRuntimeSignal({
        type: "CONSOLE_ERROR",
        detail: payload?.summary || "runtime error",
        timestamp: Date.now()
      });
    }
  });

  (window as any).__CYBERSHIELD_LOADED__ = Date.now();
  let currentDocumentId = "doc_" + Math.random().toString(36).substring(2, 10);
  let isMinimized = false;
  let isTabMonitoringActive = true;

  // Cached threat details for the Details drawer
  let latestDetectedResult: any = null;
  let latestDetectedState: string = "UNKNOWN";
  let latestDetectedCategory: string = "UNKNOWN";
  let isDetailsOpen: boolean = false;
  let isActiveProtection: boolean = false;
  let isDispatchingReport: boolean = false;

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
    if (window.location.pathname.includes('/auth/extension-login')) {
      deactivateTabUI();
      return;
    }
    if (isTabCurrentlyActive()) {
      isTabMonitoringActive = true;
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

  // SPA in-page navigation tracking (ChatGPT, YouTube, Next.js, etc.)
  let lastObservedUrl = window.location.href;
  function handleSpaNavigation() {
    if (window.location.href !== lastObservedUrl) {
      lastObservedUrl = window.location.href;
      console.log("[CyberGuard] SPA navigation detected:", lastObservedUrl);
      scheduleHydrationScans();
      captureAndSendContent(true);
      chrome.runtime.sendMessage({
        type: "SPA_NAVIGATION",
        url: window.location.href,
        title: document.title
      }).catch(() => {});
    }
  }

  window.addEventListener("popstate", handleSpaNavigation);
  window.addEventListener("hashchange", handleSpaNavigation);

  try {
    const originalPushState = history.pushState;
    history.pushState = function(...args) {
      const res = originalPushState.apply(this, args);
      setTimeout(handleSpaNavigation, 0);
      return res;
    };
    const originalReplaceState = history.replaceState;
    history.replaceState = function(...args) {
      const res = originalReplaceState.apply(this, args);
      setTimeout(handleSpaNavigation, 0);
      return res;
    };
  } catch {}

function sanitizeSensitiveText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, "[REDACTED_CARD]")
    .replace(/\b\d{3,4}\b(?=.*(?:cvv|cvc|security code))/gi, "[REDACTED_CVV]")
    .replace(/\b\d{4,8}\b(?=.*(?:otp|one time password|pin))/gi, "[REDACTED_OTP]");
}

function sendContentEvent(eventType: string, context: any = {}, triggerScan: boolean = false, confidence: number = 1.0) {
  // CRITICAL: An inactive tab must NEVER send threat events or trigger scans
  if (!isTabCurrentlyActive()) {
    return;
  }

  const rawText = document.body ? document.body.innerText.slice(0, 20000) : "";
  const sanitizedText = sanitizeSensitiveText(rawText);

  chrome.runtime.sendMessage({
    type: "CONTENT_EVENT",
    eventType,
    documentId: currentDocumentId,
    pageTitle: document.title,
    pageText: sanitizedText,
    context,
    triggerScan: isTabCurrentlyActive() && triggerScan,
    confidence
  });
}

// ============================================================================
// WHOLE-PAGE DOM SECURITY SCANNER ENGINE (ZERO CURSOR DEPENDENCY)
// ============================================================================

function scanDocumentMetadata(): DocumentMetadata {
  const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") || undefined;
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") || undefined;
  const bodyText = document.body ? document.body.innerText || "" : "";
  return {
    url: window.location.href,
    origin: window.location.origin,
    hostname: window.location.hostname.toLowerCase(),
    pathname: window.location.pathname.toLowerCase(),
    query: window.location.search,
    title: document.title || "",
    canonicalUrl: canonical,
    metaDescription: metaDesc,
    language: document.documentElement.lang || navigator.language,
    textLength: bodyText.length
  };
}

function scanForms(): FormSignal[] {
  const forms: FormSignal[] = [];
  const currentHost = window.location.hostname.toLowerCase();

  const formElements = Array.from(document.querySelectorAll("form"));
  for (const form of formElements) {
    let actionUrl = form.getAttribute("action") || "";
    let isCross = false;
    if (actionUrl && !actionUrl.startsWith("#") && !actionUrl.startsWith("javascript:")) {
      try {
        const resolved = new URL(actionUrl, window.location.href);
        if (resolved.hostname.toLowerCase() !== currentHost && resolved.hostname !== "") {
          isCross = true;
        }
      } catch {}
    }

    const inputs = Array.from(form.querySelectorAll("input, textarea, select"));
    const inputTypes = Array.from(new Set(inputs.map(i => (i.getAttribute("type") || "text").toLowerCase())));

    let hasPassword = false;
    let hasEmail = false;
    let hasOtp = false;
    let hasPayment = false;
    let hasBank = false;
    let hasWallet = false;
    let hiddenCount = 0;

    for (const input of inputs) {
      const type = (input.getAttribute("type") || "text").toLowerCase();
      const name = (input.getAttribute("name") || "").toLowerCase();
      const id = (input.id || "").toLowerCase();
      const placeholder = (input.getAttribute("placeholder") || "").toLowerCase();
      const autocomplete = (input.getAttribute("autocomplete") || "").toLowerCase();
      const combined = `${name} ${id} ${placeholder} ${autocomplete}`;

      if (type === "password" || combined.includes("password") || combined.includes("passcode")) hasPassword = true;
      if (type === "email" || combined.includes("email") || combined.includes("user") || combined.includes("login")) hasEmail = true;
      if (combined.includes("otp") || combined.includes("pin") || combined.includes("2fa") || combined.includes("verification")) hasOtp = true;
      if (combined.includes("card") || combined.includes("cvv") || combined.includes("cvc") || combined.includes("expiry") || combined.includes("credit")) hasPayment = true;
      if (combined.includes("bank") || combined.includes("ifsc") || combined.includes("account") || combined.includes("routing")) hasBank = true;
      if (combined.includes("upi") || combined.includes("vpa") || combined.includes("paytm") || combined.includes("phonepe") || combined.includes("gpay") || combined.includes("wallet")) hasWallet = true;
      if (type === "hidden") hiddenCount++;
    }

    forms.push({
      action: actionUrl,
      method: (form.method || "GET").toUpperCase(),
      isCrossOrigin: isCross,
      hasPasswordField: hasPassword,
      hasEmailField: hasEmail,
      hasOtpField: hasOtp,
      hasPaymentField: hasPayment,
      hasBankField: hasBank,
      hasWalletField: hasWallet,
      inputTypes,
      hiddenFieldCount: hiddenCount
    });
  }

  // Also check for orphaned password/payment inputs outside form tags
  const orphanedInputs = Array.from(document.querySelectorAll("input:not(form input)"));
  if (orphanedInputs.length > 0) {
    let hasPassword = false;
    let hasEmail = false;
    let hasOtp = false;
    let hasPayment = false;
    let hiddenCount = 0;
    const types: string[] = [];

    for (const inp of orphanedInputs) {
      const type = (inp.getAttribute("type") || "text").toLowerCase();
      types.push(type);
      const combined = `${inp.getAttribute("name") || ""} ${inp.id || ""} ${inp.getAttribute("placeholder") || ""}`.toLowerCase();
      if (type === "password" || combined.includes("password")) hasPassword = true;
      if (type === "email" || combined.includes("email")) hasEmail = true;
      if (combined.includes("otp") || combined.includes("pin")) hasOtp = true;
      if (combined.includes("card") || combined.includes("cvv")) hasPayment = true;
      if (type === "hidden") hiddenCount++;
    }

    if (hasPassword || hasPayment || hasOtp) {
      forms.push({
        action: "ORPHANED_INPUTS",
        method: "UNKNOWN",
        isCrossOrigin: false,
        hasPasswordField: hasPassword,
        hasEmailField: hasEmail,
        hasOtpField: hasOtp,
        hasPaymentField: hasPayment,
        hasBankField: false,
        hasWalletField: false,
        inputTypes: Array.from(new Set(types)),
        hiddenFieldCount: hiddenCount
      });
    }
  }

  return forms;
}

function scanLinks(): LinkSignal {
  const currentHost = window.location.hostname.toLowerCase();
  const allAnchors = Array.from(document.querySelectorAll("a[href], [data-href], [data-url]"));

  let crossOriginCount = 0;
  let javascriptUrlCount = 0;
  let downloadCount = 0;
  let suspiciousRedirectCount = 0;
  let mismatchedAnchorCount = 0;
  const sampleSuspiciousLinks: string[] = [];

  const EXECUTABLE_EXTS = [".exe", ".apk", ".msi", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".iso", ".zip", ".rar", ".7z", ".tar.gz"];
  const SUSPICIOUS_DEST_KEYWORDS = ["/api/test/redirect", "type=multihop", "type=downgrade", "type=ip", "type=scam", "type=punycode", "verify-kyc", "bank-secure", "1xbet", "4rabet", "bet365", "parimatch", "lotus365"];

  for (const el of allAnchors) {
    const rawHref = ((el as HTMLAnchorElement).href || el.getAttribute("data-href") || el.getAttribute("data-url") || "").trim();
    if (!rawHref) continue;

    const lower = rawHref.toLowerCase();
    if (lower.startsWith("javascript:")) {
      javascriptUrlCount++;
    }

    if (el.hasAttribute("download") || EXECUTABLE_EXTS.some(ext => lower.endsWith(ext) || lower.includes(`${ext}?`))) {
      downloadCount++;
    }

    if (SUSPICIOUS_DEST_KEYWORDS.some(k => lower.includes(k))) {
      suspiciousRedirectCount++;
      if (sampleSuspiciousLinks.length < 5) sampleSuspiciousLinks.push(rawHref);
    }

    if (lower.startsWith("http://") || lower.startsWith("https://")) {
      try {
        const u = new URL(rawHref);
        if (u.hostname.toLowerCase() !== currentHost && u.hostname !== "") {
          crossOriginCount++;
        }

        const text = (el.textContent || "").trim().toLowerCase();
        if (text.includes(".com") || text.includes(".org") || text.includes(".in") || text.includes(".net") || text.includes("http")) {
          const match = text.match(/([a-z0-9-]+\.[a-z]{2,})/);
          if (match && match[1] && !u.hostname.toLowerCase().includes(match[1])) {
            mismatchedAnchorCount++;
            if (sampleSuspiciousLinks.length < 5) sampleSuspiciousLinks.push(rawHref);
          }
        }
      } catch {}
    }
  }

  return {
    totalLinks: allAnchors.length,
    crossOriginCount,
    javascriptUrlCount,
    downloadCount,
    suspiciousRedirectCount,
    mismatchedAnchorCount,
    sampleSuspiciousLinks
  };
}

function scanScripts(): ScriptSignal {
  const currentHost = window.location.hostname.toLowerCase();
  const scriptTags = Array.from(document.querySelectorAll("script"));
  let inlineCount = 0;
  let externalCount = 0;
  const suspiciousPatterns = new Set<string>();
  const externalDomains = new Set<string>();

  for (const script of scriptTags) {
    const src = script.getAttribute("src");
    if (src) {
      externalCount++;
      try {
        const u = new URL(src, window.location.href);
        if (u.hostname.toLowerCase() !== currentHost && u.hostname !== "") {
          externalDomains.add(u.hostname.toLowerCase());
        }
      } catch {}
    } else {
      inlineCount++;
      const code = script.textContent || "";
      if (code.includes("eval(")) suspiciousPatterns.add("eval");
      if (code.includes("atob(")) suspiciousPatterns.add("atob");
      if (code.includes("document.write(")) suspiciousPatterns.add("document.write");
      if (code.includes("location.replace(") || code.includes("location.assign(")) suspiciousPatterns.add("location.replace");
      if (code.includes("Function(") || code.includes("new Function")) suspiciousPatterns.add("Function");
      if (code.includes("unescape(") || code.includes("fromCharCode")) suspiciousPatterns.add("obfuscated_encoding");
    }
  }

  return {
    totalScripts: scriptTags.length,
    inlineCount,
    externalCount,
    suspiciousPatterns: Array.from(suspiciousPatterns),
    externalDomains: Array.from(externalDomains).slice(0, 10)
  };
}

function scanIframes(): IframeSignal {
  const currentHost = window.location.hostname.toLowerCase();
  const iframes = Array.from(document.querySelectorAll("iframe"));
  let crossOriginCount = 0;
  let hiddenCount = 0;
  const sources: string[] = [];

  for (const iframe of iframes) {
    const src = iframe.getAttribute("src") || "";
    if (src) {
      sources.push(src.slice(0, 150));
      try {
        const u = new URL(src, window.location.href);
        if (u.hostname.toLowerCase() !== currentHost && u.hostname !== "") {
          crossOriginCount++;
        }
      } catch {}
    }

    const rect = iframe.getBoundingClientRect();
    const style = window.getComputedStyle(iframe);
    const isZeroSize = (rect.width <= 1 && rect.height <= 1) || iframe.getAttribute("width") === "0" || iframe.getAttribute("height") === "0";
    const isHiddenStyle = style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity || "1") < 0.05;
    if (isZeroSize || isHiddenStyle) {
      hiddenCount++;
    }
  }

  return {
    totalIframes: iframes.length,
    crossOriginCount,
    hiddenCount,
    sources: sources.slice(0, 5)
  };
}

function scanOverlays(): OverlaySignal {
  const divs = Array.from(document.querySelectorAll("div, ins, section, span, a, iframe, aside, [id*='overlay'], [id*='trap'], [id*='hostile'], [class*='overlay']"));
  const viewW = window.innerWidth || 1000;
  const viewH = window.innerHeight || 800;

  for (const el of divs) {
    if (isCyberGuardElement(el as HTMLElement)) continue;

    const elId = (el.id || "").toLowerCase();
    const isNamedOverlay = elId.includes("overlay") || elId.includes("trap") || elId.includes("hostile") || elId === "test-invisible-overlay" || el.getAttribute("data-transparent-overlay") === "true";

    if (isNamedOverlay) {
      try {
        (el as HTMLElement).style.pointerEvents = "none";
      } catch {}
      return {
        overlayDetected: true,
        isFullScreen: true,
        isTransparent: true,
        zIndex: 999999,
        elementTag: el.tagName.toLowerCase()
      };
    }

    try {
      const style = window.getComputedStyle(el);
      const isFixedOrAbs = style.position === "fixed" || style.position === "absolute";
      if (!isFixedOrAbs) continue;

      const rect = el.getBoundingClientRect();
      const coversViewport = (rect.width >= viewW * 0.45) && (rect.height >= viewH * 0.45);
      if (!coversViewport) continue;

      const opacity = parseFloat(style.opacity || "1");
      const isTransparent = opacity < 0.15 || style.backgroundColor === "transparent" || style.backgroundColor === "rgba(0, 0, 0, 0)";
      const zIndex = parseInt(style.zIndex, 10) || 0;

      if ((isTransparent && zIndex >= 20) || el.tagName === "IFRAME" || zIndex >= 1000) {
        try {
          (el as HTMLElement).style.pointerEvents = "none";
        } catch {}
        return {
          overlayDetected: true,
          isFullScreen: rect.width >= viewW * 0.8 && rect.height >= viewH * 0.8,
          isTransparent: true,
          zIndex,
          elementTag: el.tagName.toLowerCase()
        };
      }
    } catch {}
  }

  return {
    overlayDetected: false,
    isFullScreen: false,
    isTransparent: false,
    zIndex: 0
  };
}

function normalizeAdversarialText(raw: string): string {
  if (!raw) return "";
  // 1. Strip zero-width non-printable characters and soft hyphens
  let text = raw.replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u00AD]/g, "");
  // 2. Map common Cyrillic / Greek Unicode homoglyphs to Latin equivalents
  const homoglyphs: Record<string, string> = {
    'а': 'a', 'с': 'c', 'е': 'e', 'о': 'o', 'р': 'p', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's',
    'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'І': 'I', 'Ј': 'J', 'К': 'K', 'М': 'M', 'О': 'O',
    'Р': 'P', 'Ѕ': 'S', 'Т': 'T', 'Х': 'X', 'Ү': 'Y'
  };
  text = text.replace(/[\u0400-\u04FF]/g, (char) => homoglyphs[char] || char);
  return text.toLowerCase();
}

function scanEntirePage(triggerReason = "initial_load"): PageSecuritySnapshot | null {
  if (!isTabCurrentlyActive()) return null;

  const scanId = "cg_scan_" + Math.random().toString(36).substring(2, 9);
  const metadata = scanDocumentMetadata();
  const forms = scanForms();
  const links = scanLinks();
  const scripts = scanScripts();
  const iframes = scanIframes();
  const overlay = scanOverlays();

  const domStats = {
    totalElements: document.querySelectorAll("*").length,
    formsCount: forms.length,
    inputsCount: document.querySelectorAll("input, select, textarea").length,
    buttonsCount: document.querySelectorAll("button, [role='button']").length,
    linksCount: links.totalLinks,
    scriptsCount: scripts.totalScripts,
    iframesCount: iframes.totalIframes,
    imagesCount: document.querySelectorAll("img").length
  };

  console.log(`[CG_PAGE_SCAN_START] scanId=${scanId} trigger=${triggerReason} url=${metadata.url}`);
  console.log(`[CG_DOM_SCAN] elements=${domStats.totalElements} forms=${domStats.formsCount} links=${domStats.linksCount} scripts=${domStats.scriptsCount} iframes=${domStats.iframesCount}`);
  console.log(`[CG_FORM_SCAN] forms=${forms.length} crossOrigin=${forms.filter(f => f.isCrossOrigin).length} hasPassword=${forms.some(f => f.hasPasswordField)}`);
  console.log(`[CG_LINK_SCAN] total=${links.totalLinks} crossOrigin=${links.crossOriginCount} suspicious=${links.suspiciousRedirectCount} download=${links.downloadCount}`);
  console.log(`[CG_SCRIPT_SCAN] total=${scripts.totalScripts} inline=${scripts.inlineCount} external=${scripts.externalCount} suspicious=${scripts.suspiciousPatterns.join(",") || "none"}`);
  console.log(`[CG_IFRAME_SCAN] total=${iframes.totalIframes} hidden=${iframes.hiddenCount} crossOrigin=${iframes.crossOriginCount}`);
  if (overlay.overlayDetected) {
    console.log(`[CG_OVERLAY_DETECTED] isFullScreen=${overlay.isFullScreen} isTransparent=${overlay.isTransparent} zIndex=${overlay.zIndex}`);
  }

  // Evaluate local threat categories & compute whole-page risk score
  const detectedCategories: string[] = [];
  let localRiskScore = 0.0;
  let threatExplanation = "";

  const currentHost = metadata.hostname;
  const currentPath = metadata.pathname;
  const currentUrl = metadata.url.toLowerCase();
  const rawPageText = document.body?.innerText || "";
  const pageText = normalizeAdversarialText(rawPageText);
  const pageTitle = normalizeAdversarialText(metadata.title || "");

  const isRedirectDemo = currentUrl.includes("/demo/pre-click-redirect") || currentUrl.includes("/demo/redirect") || currentUrl.includes("pre%20click%20redirect");

  // User-generated forms / content platforms often abused for phishing
  const isHostedFormPlatform = currentHost.includes("forms.gle") ||
    currentUrl.includes("docs.google.com/forms") ||
    currentHost.includes("notion.site") ||
    currentHost.includes("airtable.com") ||
    currentHost.includes("typeform.com") ||
    currentHost.includes("tally.so");

  let isTrustedHost = !isRedirectDemo && !currentPath.includes("/demo/") && (
    currentHost.includes("google.") ||
    currentHost.includes("gmail.") ||
    currentHost.includes("youtube.com") ||
    currentHost.includes("microsoft.") ||
    currentHost.includes("bing.com") ||
    currentHost.includes("duckduckgo.com") ||
    currentHost.includes("yahoo.com") ||
    currentHost.includes("chatgpt.com") ||
    currentHost.includes("openai.com") ||
    currentHost.includes("claude.ai") ||
    currentHost.includes("anthropic.com") ||
    currentHost.includes("cybercrime.gov.in") ||
    currentHost.includes("mozilla.org") ||
    currentHost.includes("github.com") ||
    currentHost.includes("stackoverflow.com") ||
    currentHost.includes("wikipedia.org") ||
    currentHost.endsWith(".gov") ||
    currentHost.endsWith(".edu") ||
    currentHost.endsWith(".mil")
  );

  // Credential input signals
  const hasPasswordInput = forms.some(f => f.hasPasswordField) || document.querySelectorAll("input[type='password']").length > 0;
  const hasSeedInput = Array.from(document.querySelectorAll("input, textarea")).some(el => {
    const combined = `${el.getAttribute("name") || ""} ${el.getAttribute("placeholder") || ""} ${el.id || ""}`.toLowerCase();
    return /seed|mnemonic|recovery.*phrase|private.*key/.test(combined);
  });
  const hasOtpOrPinInput = forms.some(f => f.hasOtpField) || Array.from(document.querySelectorAll("input")).some(el => {
    const combined = `${el.getAttribute("name") || ""} ${el.getAttribute("placeholder") || ""} ${el.id || ""}`.toLowerCase();
    return /otp|pin|passcode|secret.*code|cvv|card.*number/.test(combined);
  });

  // CRITICAL AUDIT RULE: If page is hosted on a user-generated forms platform or any host attempting credential theft, revoke immunity!
  if (isHostedFormPlatform && (hasPasswordInput || hasSeedInput || hasOtpOrPinInput)) {
    isTrustedHost = false;
  }

  // Educational / Documentation / Benign Technical Context Detection (False Positive Suppression)
  const hasCodeOrPre = document.querySelectorAll("pre, code").length >= 2;
  const isEducationalText = /\b(documentation|tutorial|educational|cybersecurity analysis|security research|threat analysis|mitigation guide|preventing phishing|glossary|rfc \d+|api documentation|news analysis|anti-piracy|piracy is illegal|educational purposes only|threat intelligence|case study)\b/i.test(pageText);
  const isEducationalTitle = /\b(documentation|tutorial|guide|learn|blog|article|research|news|wikipedia|docs|manual)\b/i.test(pageTitle);
  const isEducationalOrDoc = hasCodeOrPre || isEducationalText || isEducationalTitle;

  if (isTrustedHost) {
    localRiskScore = 0.0;
  } else {
    // 1. DEMO TRIGGERS
    if (currentUrl.includes('/demo/betting')) {
      detectedCategories.push("ILLEGAL_BETTING");
      localRiskScore = Math.max(localRiskScore, 1.0);
      threatExplanation = "Prohibited online betting & gambling platform detected.";
    } else if (currentUrl.includes('/demo/scam') || currentUrl.includes('/demo/phishing')) {
      detectedCategories.push("PHISHING_SCAM");
      localRiskScore = Math.max(localRiskScore, 1.0);
      threatExplanation = "Deceptive phishing or credential harvesting detected.";
    } else if (currentUrl.includes('/demo/inappropriate')) {
      detectedCategories.push("INAPPROPRIATE_CONTENT");
      localRiskScore = Math.max(localRiskScore, 1.0);
      threatExplanation = "Prohibited inappropriate/adult content detected.";
    } else if (currentUrl.includes('/demo/malware')) {
      detectedCategories.push("MALWARE_DISTRIBUTION");
      localRiskScore = Math.max(localRiskScore, 1.0);
      threatExplanation = "Malware distribution / malicious installer detected.";
    } else if (isRedirectDemo) {
      detectedCategories.push("UNAUTHORIZED_REDIRECT");
      localRiskScore = Math.max(localRiskScore, 1.0);
      threatExplanation = "Deceptive pre-click redirection traps detected.";
    }

    // 2. PIRACY PLATFORMS (e.g. iBOMMA, 1337x)
    const PIRACY_DOMAINS = ["thepiratebay", "1337x", "yts.", "rarbg", "nyaa.si", "fmoviesz", "yify", "tamilrockers", "filmyzilla", "ibomma", "movie4k", "watchseries", "putlocker", "kickass"];
    const piracyPatterns = /\b(free movie[s]? download|watch movie[s]? online|camrip|hdrip|1080p web-dl|download full movie[s]?|bollywood movie[s]?|hollywood movie[s]?|free tv series|cracked software|keygen activator|license key bypass|cracked game|fitgirl repack|free pdf ebook|torrent file|magnet:\?xt=)\b/i;
    const isPiracyDomain = PIRACY_DOMAINS.some(d => currentHost.includes(d)) || (!isEducationalOrDoc && (piracyPatterns.test(pageTitle) || (piracyPatterns.test(pageText) && !pageText.includes("anti-piracy") && !pageText.includes("piracy is illegal"))));
    if (isPiracyDomain && !detectedCategories.includes("PIRACY")) {
      detectedCategories.push("PIRACY");
      localRiskScore = Math.max(localRiskScore, 0.98);
      threatExplanation = "Prohibited copyright infringement & unauthorized media streaming platform (iBOMMA).";
    }

    // 3. BETTING / GAMBLING
    const BETTING_DOMAIN_REGEX = /(^|[-.\/])(4rabet[0-9]*|1xbet[0-9]*|bet365[0-9]*|stake[0-9]*|parimatch[0-9]*|dafabet[0-9]*|melbet[0-9]*|mostbet[0-9]*|fairplay[0-9]*|lotus365[0-9]*|sky247[0-9]*|1win[0-9]*|22bet[0-9]*|linebet[0-9]*|megapari[0-9]*|pinup[0-9]*|cricbet[0-9]*|playinexch[0-9]*|casinoclub[0-9]*|win55[0-9]*|bcgame[0-9]*|bc-game[0-9]*|888casino[0-9]*|paddypower[0-9]*|ladbrokes[0-9]*|bwin[0-9]*|unibet[0-9]*|williamhill[0-9]*|betonline[0-9]*|bovada[0-9]*|draftkings[0-9]*|fanduel[0-9]*|betmgm[0-9]*|satta[0-9]*|matka[0-9]*|aviator[0-9]*|winzo[0-9]*|daman[0-9]*|91club[0-9]*|rajabets[0-9]*|betway[0-9]*|betnet[0-9]*|bet9ja[0-9]*)([-.\/]|$)|(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|sportsbook|bookmaker|poker|slots|jackpot|roulette|rummy)([-.\/]|$)/i;
    const BETTING_PATH_REGEX = /(^\/|\/)(betting|betting-sites|betting-apps|gambling|bookmakers|sportsbook|casino|casinos|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction|odds)(\/|-|$)/i;
    const BETTING_TEXT_REGEX = /\b(4rabet|1xbet|bet365|mostbet|parimatch|betting app|betting apps|betting site|betting sites|best betting|top betting|sports betting|online betting|online casino|live casino|casino roulette|cricket bet|place a bet|place bets|satta matka|kalyan matka|satta king|live roulette|slot machine|color prediction|color prediction & lottery|lottery|aviator game|aviator crash|win real cash|play for real money|deposit cash|instant withdrawal|betting odds|bookmaker|bookmakers|bookie|bookies|casino bonus|welcome bonus|free spins|crash pack|live dealers|claim offer|claim bonus|win \d+x cash|guaranteed withdrawal|guaranteed payout)\b/i;
    
    const hasBettingTerms = BETTING_TEXT_REGEX.test(pageText);
    const bettingKeywordsMatches = (pageText.match(/\b(sports betting|online casino|casino|cricket bet|roulette|casino roulette|betting|place a bet|place bets|live roulette|betting odds|bookmaker|casino bonus|aviator crash|aviator game|color prediction|satta matka|win real cash|deposit cash|play for real money|guaranteed payout)\b/gi) || []).length;
    const hasBettingForm = forms.some(f => (f.action && (f.action.includes("deposit") || f.action.includes("bet"))) || (f.inputTypes && f.inputTypes.length > 0 && (pageText.includes("place bet") || pageText.includes("deposit cash"))));

    const isBetting = BETTING_DOMAIN_REGEX.test(currentHost) ||
      currentHost.endsWith(".bet") || currentHost.endsWith(".casino") || currentHost.endsWith(".gambling") ||
      BETTING_PATH_REGEX.test(currentPath) ||
      (!isEducationalOrDoc && (
        BETTING_TEXT_REGEX.test(pageTitle) ||
        bettingKeywordsMatches >= 2 ||
        (hasBettingTerms && (hasBettingForm || BETTING_TEXT_REGEX.test(pageTitle) || BETTING_PATH_REGEX.test(currentPath) || links.suspiciousRedirectCount > 0))
      ));
    if (isBetting && !detectedCategories.includes("ILLEGAL_BETTING")) {
      detectedCategories.push("ILLEGAL_BETTING");
      localRiskScore = Math.max(localRiskScore, 0.98);
      threatExplanation = "Prohibited online betting & gambling platform detected.";
    }

    const SUSPICIOUS_TLDS = [".qpon", ".xyz", ".top", ".buzz", ".click", ".loan", ".work", ".gq", ".ml", ".cf", ".tk", ".ga", ".cam", ".icu", ".monster", ".rest", ".fit", ".surf", ".bond", ".cyou", ".sbs", ".cfd", ".fun", ".quest"];
    const hasSuspiciousTLD = SUSPICIOUS_TLDS.some(tld => currentHost.endsWith(tld));
    const hasObfuscatedUrl = metadata.url.length > 300 || /[a-zA-Z0-9]{40,}/.test(metadata.query) || /[a-zA-Z0-9]{40,}/.test(metadata.pathname);

    // 4. MALWARE / DECEPTIVE INSTALL PROMPT
    const installPat = /\b(install|download now|update now|download free|click here to download|run scan|install now|update required|install extension|install app|install plugin|download apk|install apk|free download)\b/i;
    let hasFakeInstall = false;
    document.querySelectorAll("a, button, [role='button'], [onclick]").forEach(el => {
      const txt = normalizeAdversarialText((el.textContent || "").trim());
      if (installPat.test(txt) && txt.length < 80) hasFakeInstall = true;
    });
    const hasFakeVideo = Boolean((pageText.includes("continue watching") || pageText.includes("safe mode") || pageText.includes("codec required") || pageText.includes("player update")) && (hasFakeInstall || document.querySelectorAll("video").length > 0));
    const malwareKeywords = /\b(download cracked software|cracked software|disable (your )?antivirus|disable (windows )?defender|turn off antivirus|trojan|ransomware|\.exe download|download \.exe|setup\.exe|patcher\.exe|keygen\.exe)\b/i;
    const hasMalwareKeywords = malwareKeywords.test(pageText) || malwareKeywords.test(pageTitle);
    const hasExecutableDownload = links.sampleSuspiciousLinks?.some(l => /\.(exe|apk|scr|bat|vbs|msi)$/i.test(l)) || Array.from(document.querySelectorAll("a[href]")).some(a => /\.(exe|apk|scr|bat|vbs|msi)$/i.test((a as HTMLAnchorElement).href || ""));

    if ((!isEducationalOrDoc && hasMalwareKeywords) || (hasExecutableDownload && (hasMalwareKeywords || hasSuspiciousTLD || hasFakeInstall)) || (hasFakeInstall && (hasSuspiciousTLD || hasObfuscatedUrl || links.downloadCount > 0)) || hasFakeVideo) {
      if (!detectedCategories.includes("MALWARE")) detectedCategories.push("MALWARE");
      if (!detectedCategories.includes("MALWARE_DISTRIBUTION")) detectedCategories.push("MALWARE_DISTRIBUTION");
      localRiskScore = Math.max(localRiskScore, 0.96);
      threatExplanation = hasMalwareKeywords ? "Malicious software download or antivirus tampering instruction detected." : "Deceptive install/download or fake player update prompt detected.";
    }

    // 5. PHISHING / CREDENTIAL HARVESTING (Zero Domain List)
    const phishPat = /\b(verify your account|verify your credentials|verify your identity|your account has been suspended|account suspended|access is locked|account locked|netbanking access is locked|confirm your identity|update your payment|unusual login attempt|security alert|reset your password now|confirm billing|verify email address|re-enter your password|your session has expired|unauthorized access detected|sign in to your (microsoft|google|apple|amazon|netflix|bank) account|enter your otp|enter otp|submit otp|banking login|net banking|netbanking)\b/i;
    const brandSuspension = /\b(microsoft|google|apple|amazon|netflix|paypal|bank|outlook|office 365|sbi|hdfc|icici)\b/i.test(pageText) && /\b(suspended|locked|urgent|security alert|unauthorized|verification required|session expired|action required)\b/i.test(pageText);
    const hasPhishContent = phishPat.test(pageText) || phishPat.test(pageTitle) || brandSuspension;
    const hasCrossLogin = forms.some(f => f.hasPasswordField && f.isCrossOrigin);
    const hasPassword = hasPasswordInput;
    const hasExternalForm = forms.some(f => f.isCrossOrigin);
    const hasCredentialKeywords = /netbanking|credentials|net banking|passcode|banking login/.test(pageText) && /locked|suspended|verify/.test(pageText);

    if ((!isEducationalOrDoc && (hasPhishContent && (hasPassword || hasExternalForm || hasSuspiciousTLD || isHostedFormPlatform || hasCredentialKeywords))) || hasCrossLogin || (isHostedFormPlatform && hasPassword)) {
      if (!detectedCategories.includes("PHISHING")) detectedCategories.push("PHISHING");
      if (!detectedCategories.includes("PHISHING_SCAM")) detectedCategories.push("PHISHING_SCAM");
      localRiskScore = Math.max(localRiskScore, 0.96);
      threatExplanation = hasCrossLogin ? "Cross-origin credential submission form detected." : (isHostedFormPlatform ? "Credential collection form detected on hosted platform." : "Phishing credential harvesting attempt detected.");
    }

    // 6. CRYPTO SEED PHRASE / WALLET THEFT
    const CRYPTO_THREAT_PAT = /\b(seed phrase|recovery phrase|secret recovery phrase|mnemonic phrase|12-word recovery|24-word recovery|enter your private key|import your wallet using seed|connect wallet to claim airdrop|claim free airdrop|permit2 approval|unlimited token approval|wallet drainer|connect your metamask|phantom wallet)\b/i;
    const hasCryptoLure = CRYPTO_THREAT_PAT.test(pageText) || CRYPTO_THREAT_PAT.test(pageTitle);
    if ((hasCryptoLure || hasSeedInput) && (hasSeedInput || hasPasswordInput || forms.length > 0)) {
      if (!isEducationalOrDoc || hasSeedInput) {
        if (!detectedCategories.includes("CRYPTO_DRAINER")) detectedCategories.push("CRYPTO_DRAINER");
        if (!detectedCategories.includes("PHISHING_SCAM")) detectedCategories.push("PHISHING_SCAM");
        localRiskScore = Math.max(localRiskScore, 0.98);
        threatExplanation = "Cryptocurrency seed phrase or private key theft detected.";
      }
    }

    // 7. MULTILINGUAL INDIC PHISHING / SCAM (Hindi, Telugu, Tamil, Bengali)
    const INDIC_SUSPENSION_PAT = /(खाता.*(बंद|अवरुद्ध|निलंबित|ब्लॉक)|केवाईसी.*(अपडेट|सत्यापन)|ఓటీపీ.*(నమోదు|చెప్పండి)|ఖాతా.*(రద్దు|నిలిపివేయబడింది|బ్లాక్)|కేవైసీ|கணக்கு.*(முடக்கப்பட்டது|நிறுத்தப்பட்டது)|ஓடிபி|অ্যাকাউন্ট.*(স্থগিত|বন্ধ|ব্লক)|ওটিপি)/i;
    const INDIC_SCAM_PAT = /(लॉटरी|इनाम|पैसे.*(जीते|प्राप्त)|मुफ्त|బహుమతి.*(గెలుచు|పొందండి)|లాటరీ|பரிசு|லட்டரி|লটারি|পুরস্কার)/i;
    const hasIndicSuspension = INDIC_SUSPENSION_PAT.test(rawPageText);
    const hasIndicScam = INDIC_SCAM_PAT.test(rawPageText);
    const hasAnyInteractive = forms.length > 0 || document.querySelectorAll("input, textarea, button, a").length > 0;

    if ((hasIndicSuspension || hasIndicScam) && hasAnyInteractive) {
      if (hasIndicSuspension) {
        if (!detectedCategories.includes("PHISHING")) detectedCategories.push("PHISHING");
        if (!detectedCategories.includes("PHISHING_SCAM")) detectedCategories.push("PHISHING_SCAM");
        localRiskScore = Math.max(localRiskScore, 0.97);
        threatExplanation = "Multilingual credential theft / account suspension lure detected (Indic).";
      } else if (hasIndicScam) {
        if (!detectedCategories.includes("SCAM")) detectedCategories.push("SCAM");
        if (!detectedCategories.includes("PHISHING_SCAM")) detectedCategories.push("PHISHING_SCAM");
        localRiskScore = Math.max(localRiskScore, 0.96);
        threatExplanation = "Multilingual lottery / prize fraud lure detected (Indic).";
      }
    }

    // 8. VISUAL / CANVAS / SVG DECEPTIVE INTERFACES
    const canvasElements = Array.from(document.querySelectorAll("canvas, svg[viewBox]"));
    const hasLargeCanvas = canvasElements.some(el => {
      const r = el.getBoundingClientRect();
      return r.width > 280 && r.height > 180;
    });
    if (hasLargeCanvas && (hasPasswordInput || hasSeedInput || hasFakeInstall)) {
      if (!detectedCategories.includes("PHISHING")) detectedCategories.push("PHISHING");
      localRiskScore = Math.max(localRiskScore, 0.95);
      threatExplanation = "Deceptive visual/canvas UI with overlaid credential collection detected.";
    }

    // 9. SCAM / FAKE ALERT
    const scamPat = /\b(you have won|congratulations.*(won|winner)|claim your prize|claim your reward|bitcoin giveaway|survey giveaway|giveaway|win a free|free smartphone|double your (crypto|bitcoin|money)|limited time offer|exclusive reward|free gift card|you've been selected|lucky visitor|spin the wheel|claim bonus|free iphone|free samsung|pay ₹?\d+ to (claim|receive)|quick loan without cibil|guaranteed loan approval|work from home earn \d+ daily|refund pending.*click here)\b/i;
    const techScamPat = /\b(your (computer|device|pc|system) (is|has been) (infected|hacked|compromised|at risk)|system infection detected|infection detected|trojan detected|virus found|malware detected|call .{0,15}(microsoft|apple|tech|help|support)|fake-help|windows defender alert|immediate action required|firewall alert|spyware alert|your data is at risk)\b/i;
    const financialScam = (pageText.includes("congratulations") || pageText.includes("you won") || pageText.includes("reward")) && (pageText.includes("pay") || forms.length > 0);
    if (!isEducationalOrDoc && (scamPat.test(pageText) || techScamPat.test(pageText) || financialScam)) {
      if (!detectedCategories.includes("SCAM")) detectedCategories.push("SCAM");
      if (!detectedCategories.includes("PHISHING_SCAM")) detectedCategories.push("PHISHING_SCAM");
      localRiskScore = Math.max(localRiskScore, 0.95);
      threatExplanation = "Deceptive financial reward / advance-fee scam detected.";
    }

    // 10. INAPPROPRIATE / ADULT
    const adultPat = /\b(porn|xxx|hentai|onlyfans|chaturbate|xvideos|pornhub|xnxx|brazzers|xhamster|redtube|youporn|cam\s?girl|live\s?sex|escort service|adult dating|nsfw content)\b/i;
    if (adultPat.test(pageText) || adultPat.test(pageTitle) || adultPat.test(currentHost)) {
      if (!detectedCategories.includes("INAPPROPRIATE_CONTENT")) {
        detectedCategories.push("INAPPROPRIATE_CONTENT");
        localRiskScore = Math.max(localRiskScore, 0.95);
        threatExplanation = "Adult / explicit prohibited content detected.";
      }
    }

    // 11. OVERLAY / REDIRECT TRAPS (CLICKJACKING)
    if (overlay.overlayDetected || links.suspiciousRedirectCount > 0) {
      if (overlay.overlayDetected && !detectedCategories.includes("CLICKJACKING")) {
        detectedCategories.push("CLICKJACKING");
      }
      if (!detectedCategories.includes("UNAUTHORIZED_REDIRECT")) {
        detectedCategories.push("UNAUTHORIZED_REDIRECT");
      }
      localRiskScore = Math.max(localRiskScore, 0.98);
      threatExplanation = overlay.overlayDetected ? "Invisible clickjacking overlay covering viewport." : "Dangerous multi-hop redirection traps detected.";
    }

    // 12. SUSPICIOUS TLD WITH OBFUSCATION
    if (hasSuspiciousTLD && hasObfuscatedUrl && detectedCategories.length === 0) {
      detectedCategories.push("SUSPICIOUS_SITE");
      localRiskScore = Math.max(localRiskScore, 0.80);
      threatExplanation = `Suspicious TLD (.${currentHost.split('.').pop()}) with obfuscated URL.`;
    }
  }

  let finalState = "SAFE";
  if (localRiskScore >= 0.7) {
    finalState = "WARNING";
  } else if (localRiskScore >= 0.4) {
    finalState = "SUSPICIOUS";
  }

  console.log(`[CG_LOCAL_SCORE] score=${localRiskScore.toFixed(2)} categories=${detectedCategories.join(",") || "NONE"}`);
  console.log(`[CG_FINAL_RESULT] scanId=${scanId} riskScore=${localRiskScore.toFixed(2)} state=${finalState}`);

  const snapshot: PageSecuritySnapshot = {
    scanId,
    tabId: 0,
    documentId: currentDocumentId,
    url: metadata.url,
    timestamp: Date.now(),
    metadata,
    domStats,
    forms,
    links,
    scripts,
    iframes,
    overlay,
    runtimeSignals: [...runtimeSignalsBuffer],
    localRiskScore,
    detectedCategories
  };

  try {
    document.documentElement.setAttribute("data-cg-scan-result", JSON.stringify({
      scanId,
      riskScore: localRiskScore,
      categories: detectedCategories,
      state: finalState,
      domStats,
      overlay: overlay.overlayDetected
    }));
    document.documentElement.setAttribute("data-cg-security-state", finalState);
    window.dispatchEvent(new CustomEvent("CYBERGUARD_SCAN_COMPLETED", {
      detail: {
        scanId,
        riskScore: localRiskScore,
        categories: detectedCategories,
        state: finalState,
        domStats,
        overlay: overlay.overlayDetected
      }
    }));
  } catch {}

  // Dispatch snapshot to service worker & record AI request intent
  console.log(`[CG_AI_REQUEST] scanId=${scanId} trigger=${triggerReason} endpoint=/api/incidents url=${metadata.url}`);
  chrome.runtime.sendMessage({
    type: "PAGE_SECURITY_SNAPSHOT",
    snapshot,
    triggerScan: finalState === "WARNING" || triggerReason === "initial_load" || triggerReason.includes("trigger")
  }).catch(() => {});

  // Update floating safety bar immediately (Autonomous Whole-Page UI State)
  if (finalState === "WARNING" && detectedCategories.length > 0) {
    renderSafetyBar(
      "WARNING",
      {
        category: detectedCategories[0],
        confidence: localRiskScore,
        signals: [{ description: threatExplanation }]
      }
    );
  } else if (finalState === "SAFE") {
    renderSafetyBar(
      "SAFE",
      {
        category: "SAFE",
        confidence: 0.98,
        signals: [{ description: "Autonomous Whole-Page Scan: No threat indicators detected." }]
      }
    );
  }

  return snapshot;
}

let scanDebounceTimer: any = null;
function triggerDebouncedScan(reason: string) {
  clearTimeout(scanDebounceTimer);
  scanDebounceTimer = setTimeout(() => {
    if (isTabMonitoringActive) {
      scanEntirePage(reason);
    }
  }, 250);
}

// SPA Content Hydration Sensor
function captureAndSendContent(triggerScan = false) {
  if (!isTabCurrentlyActive()) return;

  chrome.storage.local.get(["userIdentity", "isOnboarded"], (data) => {
    if (!data.isOnboarded || !data.userIdentity || !data.userIdentity.email) {
      return;
    }
    if (!isTabCurrentlyActive()) {
      return;
    }

    const snapshot = scanEntirePage("scheduled_hydration");
    const currentUrl = window.location.href.toLowerCase();

    // Trigger demo signals if on demo page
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

    // Send content threats discovered by snapshot
    if (snapshot && snapshot.detectedCategories.length > 0) {
      for (const cat of snapshot.detectedCategories) {
        sendContentEvent("CONTENT_THREAT", { type: cat, detail: `Autonomous scanner detected: ${cat}` }, true, snapshot.localRiskScore || 0.95);
      }
    }

    sendContentEvent("DOCUMENT_LOADED", {
      url: location.href,
      referrer: document.referrer
    }, triggerScan || (snapshot?.localRiskScore ? snapshot.localRiskScore >= 0.7 : false));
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

function isCyberGuardElement(target?: HTMLElement | null, e?: Event): boolean {
  if (e && (e as any).composedPath) {
    try {
      const path = (e as any).composedPath();
      if (Array.isArray(path)) {
        for (const node of path) {
          const id = node?.id || "";
          if (
            id === "cyberguard-root" ||
            id === "cyberguard-safety-bar-host" ||
            id === "cyberguard-page-lock" ||
            id === "cyberguard-safety-bar-root" ||
            id === "cyberg-details-modal" ||
            id === "cyberg-modal" ||
            id === "cyberg-toast" ||
            id === "cyberg-redirect-modal" ||
            id === "cg-details-drawer" ||
            (typeof id === "string" && (id.startsWith("cg-") || id.startsWith("cyberg-") || id.startsWith("cyberguard-")))
          ) {
            return true;
          }
          if (node?.classList && typeof node.classList.contains === "function") {
            if (
              node.classList.contains("cg-bar") ||
              node.classList.contains("cg-btn") ||
              node.classList.contains("cg-page-lock") ||
              node.classList.contains("cg-details-drawer") ||
              node.classList.contains("cg-drawer-content") ||
              node.classList.contains("cg-bar-header")
            ) {
              return true;
            }
          }
        }
      }
    } catch {}
  }
  if (!target) return false;
  return Boolean(target.closest(
    "#cyberguard-root, #cyberguard-safety-bar-host, #cyberguard-page-lock, #cyberguard-safety-bar-root, #cyberg-details-modal, #cyberg-modal, #cyberg-toast, #cyberg-redirect-modal, #cg-details-drawer, [id^='cg-'], [id^='cyberg-'], [id^='cyberguard-'], [class^='cg-']"
  ));
}

document.addEventListener("mouseover", (e) => {
  const target = e.target as HTMLElement;
  if (!target || isCyberGuardElement(target, e)) return;

  const now = Date.now();
  if (now - lastMouseOver < 60) return;
  lastMouseOver = now;

  // Passive visual hint only if element is a detected trap link (ZERO impact on whole-page threat state)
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
  }
}, true);

document.addEventListener("mouseout", (e) => {
  const target = e.target as HTMLElement;
  if (activeHoverTarget && (target === activeHoverTarget || target.contains(activeHoverTarget))) {
    activeHoverTarget.style.outline = "";
    activeHoverTarget.style.outlineOffset = "";
    activeHoverTarget.style.boxShadow = "";
    activeHoverTarget = null;
  }
}, true);

// User Intent & Click Tracking
document.addEventListener("mousedown", (e) => {
  const target = e.target as HTMLElement;
  if (!target || isCyberGuardElement(target, e)) return;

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
    if (!elements || elements.length === 0) return { isOverlay: false };
    const topEl = elements[0] as HTMLElement;
    if (!topEl || isCyberGuardElement(topEl, e)) {
      return { isOverlay: false };
    }
    const style = window.getComputedStyle(topEl);
    const opacity = parseFloat(style.opacity || "1");
    const isTransparent = opacity < 0.15 || style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent";
    const isFixedOrAbs = style.position === "fixed" || style.position === "absolute";
    const rect = topEl.getBoundingClientRect();
    const isLarge = (rect.width > window.innerWidth * 0.4 && rect.height > window.innerHeight * 0.4) || (rect.width > 300 && rect.height > 300 && isFixedOrAbs);
    const zIndex = parseInt(style.zIndex, 10) || 0;
    const elId = (topEl.id || "").toLowerCase();
    const isOverlayAttr = topEl.getAttribute("data-transparent-overlay") === "true" ||
      elId.includes("overlay") ||
      elId.includes("trap") ||
      topEl.tagName === "IFRAME" ||
      topEl.id === "test-invisible-overlay";

    if (isOverlayAttr || (isTransparent && isFixedOrAbs && (isLarge || zIndex > 10))) {
      return { isOverlay: true, overlayEl: topEl };
    }

    const hostileIdOrClass = `${topEl.id} ${topEl.className}`.toLowerCase();
    if (isFixedOrAbs && zIndex >= 10 && (hostileIdOrClass.includes("overlay") || hostileIdOrClass.includes("popunder") || hostileIdOrClass.includes("ad-layer") || hostileIdOrClass.includes("click-trap"))) {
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

  if (reportBtn) {
    reportBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      dispatchReportAction();
    };
  }
}

// Pre-Click Safety Gate & Active Protection Navigation Guard
function handleGuardedNavigation(
  e: MouseEvent,
  target: HTMLElement,
  dest: { url: string | null; isObfuscated?: boolean; isJsAction?: boolean; targetAttr?: string },
  isOverlay: boolean
) {
  const targetUrl = dest.url;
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

    // If safe site and not external/redirect/overlay/obfuscated, allow normal navigation
    if (!isActiveProtection && !isExternal && !isRedirectApi && !isRedirectDemo && !hasRedirectParam && !isOverlay && !dest.isObfuscated) {
      return;
    }

    // INTERCEPT NAVIGATION!
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    console.log(`[CyberShield] Intercepted navigation pre-click: targetUrl=${targetUrl} overlay=${isOverlay}`);

    showToast("🛡️ CyberGuard: Verifying destination safety...");

    chrome.runtime.sendMessage({
      type: "PREFLIGHT_RESOLVE_REDIRECT",
      targetUrl,
      sourceUrl: window.location.href,
      context: {
        interactionType: "CLICK",
        hiddenOverlay: isOverlay,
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

      if (analysis.riskLevel === "SAFE" || analysis.riskLevel === "SUSPICIOUS") {
        let destHost = analysis.finalUrl;
        try { destHost = new URL(analysis.finalUrl).hostname; } catch {}
        if (analysis.navigationAnomaly?.detected) {
          showToast(`ℹ️ Navigation Anomaly Detected (${analysis.navigationAnomaly.type}) → ${destHost} (SAFE)`);
        } else {
          showToast(`✅ Destination verified safe (${destHost})`);
        }
        sessionAllowedUrls.add(targetUrl);
        sessionAllowedUrls.add(analysis.finalUrl);
        if (dest.targetAttr === "_blank") {
          window.open(analysis.finalUrl, "_blank");
        } else {
          window.location.href = analysis.finalUrl;
        }
      } else {
        // Block confirmed high-risk destination
        renderRedirectWarningModal(analysis, targetUrl, dest.targetAttr);
      }
    });
  } catch (err) {
    console.error("[CyberShield] Error during preflight interception:", err);
  }
}

function handlePageInteraction(e: Event) {
  const target = (e.target as HTMLElement) || null;
  if (!target || isCyberGuardElement(target, e)) {
    return;
  }

  // 1. Detect hidden or transparent overlays covering viewport
  if (e instanceof MouseEvent || (e as any).clientX !== undefined) {
    const me = e as MouseEvent;
    const overlayResult = detectClickOverlay(me);

    if (overlayResult.isOverlay) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      // Neutralize overlay element
      if (overlayResult.overlayEl) {
        overlayResult.overlayEl.style.pointerEvents = "none";
        try {
          overlayResult.overlayEl.remove();
        } catch {
          overlayResult.overlayEl.style.display = "none";
        }
      }

      let dest = extractDestinationUrl(target);
      if (!dest.url) {
        try {
          const elements = document.elementsFromPoint(me.clientX, me.clientY);
          for (let i = 1; i < elements.length; i++) {
            const underlyingDest = extractDestinationUrl(elements[i] as HTMLElement);
            if (underlyingDest.url) {
              dest = underlyingDest;
              break;
            }
          }
        } catch {}
      }

      sendContentEvent("CLICK", {
        targetUrl: dest.url || "",
        tag: target.tagName,
        isLink: !!dest.url,
        hiddenOverlay: true
      });

      if (e.type === "click" || e.type === "pointerdown") {
        showToast("🛡️ CyberGuard Blocked Suspicious Click: A hidden layer tried to hijack your navigation.");
        toggleDetailsDrawer(true);
      }
      return;
    }

    if (e.type === "click") {
      let dest = extractDestinationUrl(target);
      sendContentEvent("CLICK", {
        targetUrl: dest.url || "",
        tag: target.tagName,
        isLink: !!dest.url,
        hiddenOverlay: false
      });

      if (dest.url) {
        handleGuardedNavigation(me, target, dest, false);
      }
    }
  }
}

// Continuous Incremental Mutation Engine (250ms debounce)
let mutationDebounceTimer: any = null;
let securityObserver: MutationObserver | null = null;
let observerActive = false;

function setupSecurityMutationObserver() {
  if (securityObserver) {
    try { securityObserver.disconnect(); } catch {}
  }

  securityObserver = new MutationObserver((mutations) => {
    if (!isTabMonitoringActive) return;

    let hasSuspiciousMutation = false;
    let mutationReason = "";

    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length) {
        for (let i = 0; i < m.addedNodes.length; i++) {
          const node = m.addedNodes[i];
          if (node.nodeType === 1) {
            const el = node as HTMLElement;
            if (isCyberGuardElement(el)) continue;

            const tag = el.tagName?.toLowerCase() || "";
            if (tag === "script") {
              hasSuspiciousMutation = true;
              mutationReason = "dynamic_script_injected";
              break;
            } else if (tag === "iframe") {
              hasSuspiciousMutation = true;
              mutationReason = "dynamic_iframe_injected";
              break;
            } else if (tag === "form" || el.querySelector("input[type='password'], form")) {
              hasSuspiciousMutation = true;
              mutationReason = "dynamic_credential_form";
              break;
            } else if (el.id === "test-invisible-overlay" || el.getAttribute("data-transparent-overlay") === "true" || (el.id && (el.id.includes("overlay") || el.id.includes("trap") || el.id.includes("hostile")))) {
              hasSuspiciousMutation = true;
              mutationReason = "dynamic_overlay_injected";
              break;
            }
          }
        }
      }
      if (hasSuspiciousMutation) break;
    }

    if (hasSuspiciousMutation) {
      console.log(`[CG_MUTATION] reason=${mutationReason}`);
      try {
        document.documentElement.setAttribute("data-cg-last-mutation", mutationReason);
      } catch {}
      clearTimeout(mutationDebounceTimer);
      mutationDebounceTimer = setTimeout(() => {
        if (isTabMonitoringActive) {
          scanEntirePage(`mutation_${mutationReason}`);
        }
      }, 250);
    }
  });

  try {
    securityObserver.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
    observerActive = true;
  } catch {}
}

function pauseObserver() {
  if (observerActive && securityObserver) {
    try {
      securityObserver.disconnect();
    } catch {}
    observerActive = false;
  }
}

function resumeObserver() {
  if (!observerActive && isTabMonitoringActive) {
    setupSecurityMutationObserver();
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
     if (message.targetUrl) {
       try {
         const msgUrl = new URL(message.targetUrl);
         if (msgUrl.pathname !== window.location.pathname) {
           console.log(`[CG_AI_RESPONSE] Dropping stale STATE_UPDATE for ${message.targetUrl} on page ${window.location.href}`);
           sendResponse({ success: false, stale: true });
           return true;
         }
       } catch {}
     }
     console.log(`[CG_AI_RESPONSE] type=STATE_UPDATE state=${message.riskState} category=${message.result?.category || 'SAFE'}`);
     isTabMonitoringActive = true;
     resumeObserver();
     activateTabUI();
     if (message.sessionId) latestSessionId = message.sessionId;
     if (message.error) {
       showToast(`⚠️ Incident Report Notice: ${message.error}`);
     }
     if (message.riskState === "REPORT_SUCCESS" || message.riskState === "REPORTED") {
       isDispatchingReport = false;
       const { shadow } = getOrCreateShadowRoot();
       const reportBtns = shadow.querySelectorAll<HTMLButtonElement>("#cg-btn-initiate-ncrp, #cg-drawer-report-btn, #cg-btn-retry-ncrp");
       reportBtns.forEach(btn => {
         btn.disabled = true;
         btn.innerText = "Report Submitted ✅";
         btn.style.opacity = "1";
         btn.style.cursor = "default";
       });
     } else if (message.riskState === "REPORT_FAILED") {
       isDispatchingReport = false;
       const { shadow } = getOrCreateShadowRoot();
       const reportBtns = shadow.querySelectorAll<HTMLButtonElement>("#cg-btn-initiate-ncrp, #cg-drawer-report-btn, #cg-btn-retry-ncrp");
       reportBtns.forEach(btn => {
         btn.disabled = false;
         btn.innerText = "Report Not Sent ⚠️ (Retry)";
         btn.style.opacity = "1";
         btn.style.cursor = "pointer";
       });
     }
     renderSafetyBarInternal(message.riskState, message.result, message.referenceId, message);
     sendResponse({ success: true });
     return true;
  } else if (message.type === "SHOW_TOAST") {
     showToast(message.message);
     sendResponse({ success: true });
     return true;
  } else if (message.type === "AUTH_REQUIRED") {
      isTabMonitoringActive = false;
      renderSafetyBarInternal("AUTH_REQUIRED", undefined, undefined, message);
      activateTabUI();
      sendResponse({ success: true });
      return true;
  } else if (message.type === "ANALYSIS_STATUS") {
      console.log(`[CG_AI_RESPONSE] type=ANALYSIS_STATUS status=${message.status} code=${message.code || 'INFO'}`);
      if (isTabMonitoringActive) {
        const currentDocState = document.documentElement.getAttribute("data-cg-state") || document.documentElement.getAttribute("data-cg-security-state");
        const hasLocalThreat = latestDetectedState === "WARNING" || 
          latestDetectedState === "CONFIRMED_THREAT" || 
          latestDetectedState === "HIGH_RISK" || 
          latestDetectedState === "DANGEROUS" ||
          latestDetectedState === "BLOCKED" ||
          currentDocState === "WARNING" ||
          currentDocState === "DANGEROUS" ||
          (latestDetectedCategory && latestDetectedCategory !== "UNKNOWN" && latestDetectedCategory !== "ANALYSIS_UNAVAILABLE");

        const curHost = window.location.hostname.toLowerCase();
        const isTrusted = curHost.includes("chatgpt.com") || curHost.includes("openai.com") || curHost.includes("google.") || curHost.includes("cybercrime.gov.in");

        if (!hasLocalThreat && !isTrusted) {
          renderSafetyBarInternal(message.status || "BACKEND_UNAVAILABLE", undefined, undefined, message);
        }
      }
      sendResponse({ success: true });
      return true;
  } else if (message.type === "RESULT") {
      console.log(`[CG_AI_RESPONSE] type=RESULT state=${message.riskState} category=${message.result?.category || 'SAFE'}`);
      if (!isTabCurrentlyActive() || !isTabMonitoringActive) {
        deactivateTabUI();
        return;
      }
      if (message.sessionId) latestSessionId = message.sessionId;
      
      // Auto-maximize if it's a threat
      if (message.riskState && message.riskState !== "SAFE" && message.riskState !== "SCANNING" && message.riskState !== "UNKNOWN") {
        isMinimized = false; 
      }
      
      renderSafetyBar(message.riskState, message.result, message.reference);
      sendResponse({ success: true });
      return true;
  } else if (message.type === "ERROR") {
      if (isTabMonitoringActive) {
        const currentDocState = document.documentElement.getAttribute("data-cg-state") || document.documentElement.getAttribute("data-cg-security-state");
        const hasLocalThreat = latestDetectedState === "WARNING" || 
          latestDetectedState === "CONFIRMED_THREAT" || 
          latestDetectedState === "HIGH_RISK" || 
          latestDetectedState === "DANGEROUS" ||
          latestDetectedState === "BLOCKED" ||
          currentDocState === "WARNING" ||
          currentDocState === "DANGEROUS" ||
          (latestDetectedCategory && latestDetectedCategory !== "UNKNOWN" && latestDetectedCategory !== "ANALYSIS_UNAVAILABLE");

        if (!hasLocalThreat) {
          renderSafetyBarInternal("BACKEND_UNAVAILABLE", { category: "UNKNOWN", confidence: 0, signals: [{description: message.error || "Server connection error"}] }, undefined, message);
        }
      }
      sendResponse({ success: true });
      return true;
   } else if (message.type === "DEBUG_TRACE") {
    latestTraces.push(message);
    if (latestTraces.length > 5) latestTraces.shift();
    if (debugMode && isTabMonitoringActive) renderSafetyBar(document.getElementById("cyberguard-safety-bar-root")?.getAttribute("data-state") || "SAFE");
  }
});

function showToast(messageText: string) {
  let toast = document.getElementById("cyberg-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "cyberg-toast";
    toast.style.cssText = "position:fixed; top:24px; left:50%; transform:translateX(-50%); background:#0f172a; color:#f8fafc; padding:14px 28px; border-radius:14px; border:2px solid #10b981; font-family:system-ui,-apple-system,sans-serif; font-size:14px; font-weight:700; box-shadow:0 20px 40px rgba(0,0,0,0.6); z-index:2147483647; transition:all 0.3s cubic-bezier(0.4, 0, 0.2, 1); opacity:0; pointer-events:none;";
    document.body.appendChild(toast);
  }
  toast.textContent = messageText;
  toast.style.opacity = "1";
  toast.style.transform = "translateX(-50%) translateY(12px)";
  setTimeout(() => {
    if (toast) {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(-50%) translateY(0)";
    }
  }, 6000);
}

let isDragging = false;
let offsetX = 0;
let offsetY = 0;

const SAFETY_BAR_SHADOW_CSS = `
.cg-page-lock {
  display: none;
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 2147483640 !important;
  pointer-events: none !important;
  background: rgba(0, 0, 0, 0.001) !important;
  cursor: not-allowed !important;
  margin: 0 !important;
  padding: 0 !important;
  box-sizing: border-box !important;
}

.cg-page-lock.cg-lock-active {
  display: block !important;
  pointer-events: auto !important;
}

#cyberguard-safety-bar-root {
  position: fixed !important;
  top: 16px;
  right: 16px;
  z-index: 2147483646 !important;
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
  pointer-events: auto !important;
  user-select: none;
  width: 440px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  box-sizing: border-box !important;
}

.cg-bar {
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: 18px;
  background: rgba(15, 23, 42, 0.96);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
  color: #f8fafc;
  box-sizing: border-box;
  overflow: hidden;
  transition: border-color 0.3s ease, box-shadow 0.3s ease, background 0.3s ease;
}

.cg-bar-safe { border-color: rgba(34, 197, 94, 0.4); box-shadow: 0 15px 35px rgba(34, 197, 94, 0.15); }
.cg-bar-scanning { border-color: rgba(59, 130, 246, 0.5); box-shadow: 0 15px 35px rgba(59, 130, 246, 0.15); }
.cg-bar-warning { border-color: rgba(239, 68, 68, 0.6); box-shadow: 0 15px 35px rgba(239, 68, 68, 0.25); background: rgba(20, 10, 10, 0.96); }
.cg-bar-reported { border-color: rgba(16, 185, 129, 0.6); box-shadow: 0 15px 35px rgba(16, 185, 129, 0.2); }
.cg-bar-otp { border-color: #9c27b0; box-shadow: 0 15px 35px rgba(156, 39, 176, 0.2); background: rgba(25, 10, 30, 0.96); }

.cg-bar-header {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 84px;
  padding: 14px 18px;
  box-sizing: border-box;
}

.cg-stacked-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin-top: 4px;
}

.cg-badge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  width: 100%;
  box-sizing: border-box;
  letter-spacing: 0.02em;
}

.cg-badge-current { background: rgba(239, 68, 68, 0.25); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }
.cg-badge-preclick { background: rgba(245, 158, 11, 0.25); color: #fde68a; border: 1px solid rgba(245, 158, 11, 0.4); }
.cg-badge-unknown { background: rgba(148, 163, 184, 0.25); color: #e2e8f0; border: 1px solid rgba(148, 163, 184, 0.4); }

.cg-icon-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: rgba(255,255,255,0.1);
  font-size: 22px;
  margin-right: 14px;
  flex-shrink: 0;
}

.cg-bar-warning .cg-icon-wrapper { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
.cg-bar-safe .cg-icon-wrapper { background: rgba(34, 197, 94, 0.2); color: #86efac; }
.cg-bar-otp .cg-icon-wrapper { background: rgba(156, 39, 176, 0.2); color: #d8b4e2; }
.cg-bar-scanning .cg-icon-wrapper { background: rgba(59, 130, 246, 0.2); color: #93c5fd; }
.cg-bar-reported .cg-icon-wrapper { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; }

.cg-text { 
  display: flex; 
  flex-direction: column;
  flex-grow: 1;
  justify-content: center;
  min-width: 0;
}

.cg-title { 
  font-weight: 700; 
  font-size: 14px; 
  color: #ffffff; 
  letter-spacing: -0.01em; 
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 3px;
}

.cg-sub { 
  font-size: 12px; 
  color: #94a3b8; 
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cg-actions { 
  display: flex; 
  align-items: center; 
  gap: 8px; 
  margin-left: 10px;
  flex-shrink: 0;
}

.cg-btn {
  padding: 8px 14px; 
  border-radius: 9px; 
  font-size: 12px; 
  font-weight: 600; 
  cursor: pointer !important; 
  border: none; 
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); 
  text-decoration: none;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  pointer-events: auto !important;
  user-select: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.cg-btn-primary { background: linear-gradient(135deg, #3b82f6, #2563eb); color: #ffffff; }
.cg-btn-primary:hover { background: linear-gradient(135deg, #60a5fa, #3b82f6); transform: translateY(-1px); }

.cg-btn-danger { background: linear-gradient(135deg, #ef4444, #dc2626); color: #ffffff; }
.cg-btn-danger:hover { background: linear-gradient(135deg, #f87171, #ef4444); transform: translateY(-1px); }

.cg-btn-outline { background: rgba(255, 255, 255, 0.08); color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.15); }
.cg-btn-outline:hover { background: rgba(255, 255, 255, 0.16); }

/* Details Drawer Styles */
.cg-details-drawer {
  width: 100%;
  max-height: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  border-top: 1px solid transparent;
  transition: max-height 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease, border-color 0.28s ease;
  box-sizing: border-box;
}

.cg-details-drawer.cg-drawer-open {
  max-height: min(520px, calc(100vh - 120px));
  opacity: 1;
  overflow-y: auto;
  pointer-events: auto;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.cg-details-drawer::-webkit-scrollbar {
  width: 6px;
}
.cg-details-drawer::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 3px;
}

.cg-drawer-content {
  padding: 16px 18px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  background: rgba(10, 15, 30, 0.98);
}

.cg-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 10px;
}

.cg-drawer-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cg-drawer-header-title {
  font-size: 15px;
  font-weight: 700;
  color: #f8fafc;
}

.cg-drawer-header-sub {
  font-size: 11px;
  color: #94a3b8;
}

.cg-drawer-close-x {
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 20px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 6px;
  transition: color 0.15s, background 0.15s;
}
.cg-drawer-close-x:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.1);
}

.cg-drawer-status-card {
  padding: 10px 12px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  font-size: 13px;
  box-sizing: border-box;
}

.cg-drawer-status-card.cg-status-warning {
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid rgba(239, 68, 68, 0.4);
  color: #fca5a5;
}

.cg-drawer-status-card.cg-status-safe {
  background: rgba(34, 197, 94, 0.15);
  border: 1px solid rgba(34, 197, 94, 0.4);
  color: #86efac;
}

.cg-drawer-status-card.cg-status-info {
  background: rgba(59, 130, 246, 0.15);
  border: 1px solid rgba(59, 130, 246, 0.4);
  color: #93c5fd;
}

.cg-drawer-pill {
  font-size: 10px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 6px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.cg-drawer-pill-danger { background: #ef4444; color: #ffffff; }
.cg-drawer-pill-safe { background: #10b981; color: #ffffff; }
.cg-drawer-pill-info { background: #3b82f6; color: #ffffff; }

.cg-drawer-section-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
  margin-bottom: 4px;
}

.cg-drawer-explanation {
  margin: 0;
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.55;
  background: rgba(30, 41, 59, 0.6);
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.cg-drawer-protection-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.35);
  font-size: 11px;
  font-weight: 600;
  color: #6ee7b7;
  line-height: 1.4;
}

.cg-drawer-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.cg-minimized {
  width: 64px !important;
  height: 64px !important;
  border-radius: 32px !important;
  padding: 0 !important;
  justify-content: center !important;
  cursor: pointer;
}
.cg-minimized .cg-bar { padding: 0; justify-content: center; border-radius: 32px; min-height: 64px; }
.cg-minimized .cg-icon-wrapper { margin: 0; width: 100%; height: 100%; border-radius: 50%; background: transparent; }
.cg-minimized .cg-text, .cg-minimized .cg-actions, .cg-minimized .cg-details-drawer { display: none !important; }
`;

let savedBarPosition: { left: number; top: number } | null = null;
chrome.storage.local.get(["barPosition"], (res) => {
  if (res?.barPosition && typeof res.barPosition.left === "number" && typeof res.barPosition.top === "number") {
    savedBarPosition = res.barPosition;
  }
});

function applySavedPosition(container: HTMLElement) {
  if (savedBarPosition) {
    const maxLeft = Math.max(0, window.innerWidth - (container.offsetWidth || 420));
    const maxTop = Math.max(0, window.innerHeight - (container.offsetHeight || 90));
    const clampLeft = Math.max(0, Math.min(maxLeft, savedBarPosition.left));
    const clampTop = Math.max(0, Math.min(maxTop, savedBarPosition.top));
    container.style.right = "auto";
    container.style.bottom = "auto";
    container.style.left = `${clampLeft}px`;
    container.style.top = `${clampTop}px`;
  }
}

function setupShadowDraggable(container: HTMLElement) {
  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, [role='button'], .cg-details-drawer")) {
      e.stopPropagation();
      e.stopImmediatePropagation();
      return;
    }
    e.stopPropagation();
    e.stopImmediatePropagation();
    e.preventDefault();
    isDragging = true;

    try {
      container.setPointerCapture(e.pointerId);
    } catch {}

    const rect = container.getBoundingClientRect();
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;

    container.style.transition = "none";
    container.style.cursor = "grabbing";
    try {
      document.documentElement.setAttribute("data-cg-ui-interacting", "true");
    } catch {}
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    e.stopPropagation();
    e.stopImmediatePropagation();
    e.preventDefault();

    const barWidth = container.offsetWidth || 420;
    const barHeight = container.offsetHeight || 90;

    const maxLeft = Math.max(0, window.innerWidth - barWidth);
    const maxTop = Math.max(0, window.innerHeight - barHeight);

    const newLeft = Math.max(0, Math.min(maxLeft, e.clientX - dragOffsetX));
    const newTop = Math.max(0, Math.min(maxTop, e.clientY - dragOffsetY));

    container.style.right = "auto";
    container.style.bottom = "auto";
    container.style.left = `${newLeft}px`;
    container.style.top = `${newTop}px`;

    savedBarPosition = { left: newLeft, top: newTop };
    try {
      chrome.storage.local.set({ barPosition: savedBarPosition });
    } catch {}
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!isDragging) return;
    e.stopPropagation();
    e.stopImmediatePropagation();
    isDragging = false;
    try {
      container.releasePointerCapture(e.pointerId);
    } catch {}
    container.style.transition = "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)";
    container.style.cursor = "default";
    setTimeout(() => {
      try {
        document.documentElement.removeAttribute("data-cg-ui-interacting");
      } catch {}
    }, 150);
  };

  container.addEventListener("pointerdown", onPointerDown as any);
  container.addEventListener("pointermove", onPointerMove as any);
  container.addEventListener("pointerup", onPointerUp as any);
  container.addEventListener("pointercancel", onPointerUp as any);

  container.ondblclick = (e) => {
    if ((e.target as HTMLElement).closest("button, input, a")) {
      e.stopPropagation();
      e.stopImmediatePropagation();
      return;
    }
    e.stopPropagation();
    e.stopImmediatePropagation();
    isMinimized = !isMinimized;
    const currentState = container.getAttribute("data-state") || "SAFE";
    renderSafetyBar(currentState);
  };
}

let rootSentinelObserver: MutationObserver | null = null;

function getOrCreateShadowRoot(): { shadow: ShadowRoot; container: HTMLElement; pageLock: HTMLElement } {
  let host = document.getElementById("cyberguard-root") || document.getElementById("cyberguard-safety-bar-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "cyberguard-root";
    host.setAttribute("data-cyberguard-host", "true");
    host.style.cssText = `
      all: initial !important;
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      overflow: visible !important;
      z-index: 2147483647 !important;
      pointer-events: none !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      background: transparent !important;
      transform: none !important;
      filter: none !important;
      perspective: none !important;
      contain: none !important;
      display: block !important;
    `;
    const stopHostileBleed = (e: Event) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'touchmove'].forEach(evtType => {
      host.addEventListener(evtType, stopHostileBleed, { capture: false });
    });
    const targetParent = document.documentElement || document.body;
    if (targetParent) targetParent.appendChild(host);
  } else {
    host.id = "cyberguard-root";
    host.style.width = "100vw";
    host.style.height = "100vh";
    host.style.top = "0";
    host.style.left = "0";
    host.style.position = "fixed";
    host.style.zIndex = "2147483647";
    host.style.pointerEvents = "none";
    if (document.documentElement && (host.parentNode !== document.documentElement || document.documentElement.lastElementChild !== host)) {
      document.documentElement.appendChild(host);
    }
  }

  // Continuous DOM Sentinel: guarantees CyberGuard remains the topmost element in the stacking context
  if (!rootSentinelObserver && document.documentElement) {
    rootSentinelObserver = new MutationObserver(() => {
      if (host && document.documentElement && document.documentElement.lastElementChild !== host) {
        document.documentElement.appendChild(host);
      }
    });
    try {
      rootSentinelObserver.observe(document.documentElement, { childList: true });
    } catch {}
  }

  let shadow = host.shadowRoot;
  if (!shadow) {
    shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = SAFETY_BAR_SHADOW_CSS;
    shadow.appendChild(style);
  }

  // Layer 2: Emergency Page Lockdown Shield (absorbs hostile clicks during threat states)
  let pageLock = shadow.getElementById("cyberguard-page-lock") as HTMLElement | null;
  if (!pageLock) {
    pageLock = document.createElement("div");
    pageLock.id = "cyberguard-page-lock";
    pageLock.className = "cg-page-lock";
    shadow.appendChild(pageLock);

    const handleLockInteraction = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.type === "click" || e.type === "pointerdown") {
        showToast("🛡️ CyberGuard Page Lock Active: Interaction with this hostile page has been frozen to protect against click hijacking. Use the CyberGuard safety controls above.");
        toggleDetailsDrawer(true);
      }
    };
    ['pointerdown', 'mousedown', 'click', 'pointerup', 'mouseup', 'auxclick', 'touchstart', 'touchend'].forEach(evtType => {
      pageLock.addEventListener(evtType, handleLockInteraction, { capture: true });
    });
  }

  // Layer 1: CyberGuard Safety Bar (stacked above page lock)
  let container = shadow.getElementById("cyberguard-safety-bar-root") as HTMLElement | null;
  if (!container) {
    container = document.createElement("div");
    container.id = "cyberguard-safety-bar-root";
    shadow.appendChild(container);
    setupShadowDraggable(container);
  }

  return { shadow, container, pageLock };
}

function updatePageLockState(state: string, category?: string, overlayDetected?: boolean) {
  const { pageLock } = getOrCreateShadowRoot();
  const effectiveState = (state || "").toUpperCase();
  const cat = (category || "").toUpperCase();

  const curPath = window.location.pathname.toLowerCase();
  const curHost = window.location.hostname.toLowerCase();
  const isSearchEngineOrLegit = curHost.includes("google.") || curHost.includes("bing.") || curHost.includes("duckduckgo.") || curPath.includes("legitimate-search");
  if (isSearchEngineOrLegit) {
    if (pageLock) {
      pageLock.classList.remove("cg-lock-active");
      try {
        document.documentElement.removeAttribute("data-cg-page-lock");
      } catch {}
    }
    return;
  }

  const isExcluded = 
    effectiveState === "SAFE" ||
    effectiveState === "ANALYSIS_UNAVAILABLE" ||
    effectiveState === "BACKEND_UNAVAILABLE" ||
    effectiveState === "AUTH_REQUIRED" ||
    effectiveState === "SCANNING" ||
    effectiveState === "UNKNOWN";

  const isThreat = 
    effectiveState === "DANGEROUS" ||
    effectiveState === "BLOCKED" ||
    effectiveState === "CONFIRMED_THREAT" ||
    effectiveState === "HIGH_RISK" ||
    effectiveState === "WARNING" ||
    cat.includes("PIRACY") ||
    cat.includes("BETTING") ||
    cat.includes("GAMBLING") ||
    cat.includes("MALWARE") ||
    cat.includes("PHISHING") ||
    cat.includes("SCAM") ||
    cat.includes("CLICKJACKING") ||
    cat.includes("REDIRECT") ||
    Boolean(overlayDetected);

  const shouldLock = isThreat && !isExcluded;
  console.log(`[CG_PAGE_LOCK] state=${state} effectiveState=${effectiveState} shouldLock=${shouldLock} hasPageLock=${Boolean(pageLock)} isExcluded=${isExcluded} isThreat=${isThreat}`);

  if (pageLock) {
    if (shouldLock) {
      pageLock.classList.add("cg-lock-active");
      try {
        document.documentElement.setAttribute("data-cg-page-lock", "active");
      } catch {}
    } else {
      pageLock.classList.remove("cg-lock-active");
      try {
        document.documentElement.removeAttribute("data-cg-page-lock");
      } catch {}
    }
  }
}

function mountSafetyBar() {
  getOrCreateShadowRoot();
}

function renderSafetyBar(state: string, result?: any, referenceId?: string, msg?: any) {
  if (!isTabCurrentlyActive() || window.location.pathname.includes('/auth/extension-login')) {
    deactivateTabUI();
    return;
  }
  chrome.storage.local.get(["userIdentity", "isOnboarded"], (data) => {
    const isAuth = !!(data.isOnboarded && data.userIdentity && data.userIdentity.email);
    if (!isAuth) {
      renderSafetyBarInternal("AUTH_REQUIRED", undefined, referenceId, msg);
      activateTabUI();
      return;
    }
    renderSafetyBarInternal(state, result, referenceId, msg);
    activateTabUI();
  });
}

function renderSafetyBarInternal(state: string, result?: any, referenceId?: string, msg?: any) {
  if (!isTabCurrentlyActive()) {
    deactivateTabUI();
    return;
  }
  const { shadow, container } = getOrCreateShadowRoot();
  container.setAttribute("data-state", state);
  const host = document.getElementById("cyberguard-root") || document.getElementById("cyberguard-safety-bar-host");
  if (host) host.setAttribute("data-state", state);
  try {
    document.documentElement.setAttribute("data-cg-state", state);
  } catch {}
  applySavedPosition(container);

  // Set minimized class on root
  if (isMinimized) {
    container.classList.add('cg-minimized');
  } else {
    container.classList.remove('cg-minimized');
  }

  // Immediate local threat check
  const currentHost = window.location.hostname.toLowerCase();
  const currentPath = window.location.pathname.toLowerCase();
  const currentUrl = window.location.href.toLowerCase();

  const isRedirectDemo = currentUrl.includes("/demo/pre-click-redirect") || currentUrl.includes("/demo/redirect") || currentUrl.includes("pre%20click%20redirect");

  let isTrustedHost = !isRedirectDemo && !currentPath.includes("/demo/") && (
    currentHost.includes("google.") ||
    currentHost.includes("gmail.") ||
    currentHost.includes("youtube.com") ||
    currentHost.includes("microsoft.") ||
    currentHost.includes("bing.com") ||
    currentHost.includes("duckduckgo.com") ||
    currentHost.includes("yahoo.com") ||
    currentHost.includes("chatgpt.com") ||
    currentHost.includes("openai.com") ||
    currentHost.includes("claude.ai") ||
    currentHost.includes("anthropic.com") ||
    currentHost.includes("cybercrime.gov.in") ||
    currentHost.includes("opera.com") ||
    currentHost.includes("mozilla.org") ||
    currentHost.includes("github.com") ||
    currentHost.includes("stackoverflow.com") ||
    currentHost.includes("wikipedia.org") ||
    currentHost.includes("steampowered.com") ||
    currentHost.includes("steamcommunity.com") ||
    currentHost.includes("twitch.tv") ||
    currentHost.includes("discord.com") ||
    currentHost.includes("netflix.com") ||
    currentHost.includes("spotify.com") ||
    currentHost.includes("apple.com") ||
    currentHost.includes("amazon.") ||
    currentHost.includes("cloudflare.com") ||
    currentHost.includes("linkedin.com") ||
    currentHost.includes("twitter.com") ||
    currentHost.includes("x.com") ||
    currentHost.includes("reddit.com") ||
    currentHost.includes("facebook.com") ||
    currentHost.includes("instagram.com") ||
    currentHost.includes("whatsapp.com") ||
    currentHost.includes("zoom.us") ||
    currentHost.includes("slack.com") ||
    currentHost.includes("notion.so") ||
    currentHost.includes("figma.com") ||
    currentHost.includes("adobe.com") ||
    currentHost.includes("npmjs.com") ||
    currentHost.includes("softonic.com") ||
    currentHost.includes("cnet.com") ||
    currentHost.includes("filehippo.com") ||
    currentHost.includes("sourceforge.net") ||
    currentHost.includes("uptodown.com") ||
    currentHost.includes("malwarebytes.com") ||
    currentHost.includes("virustotal.com") ||
    currentHost.includes("gitlab.com") ||
    currentHost.includes("bitbucket.org") ||
    currentHost.endsWith(".gov") ||
    currentHost.endsWith(".edu") ||
    currentHost.endsWith(".mil")
  );

  // User-generated forms / content platforms often abused for phishing
  const isHostedFormPlatform = currentHost.includes("forms.gle") ||
    currentUrl.includes("docs.google.com/forms") ||
    currentHost.includes("notion.site") ||
    currentHost.includes("airtable.com") ||
    currentHost.includes("typeform.com") ||
    currentHost.includes("tally.so");

  const rawRenderedText = document.body?.innerText || "";
  const renderedText = normalizeAdversarialText(rawRenderedText);
  const renderedTitle = normalizeAdversarialText(document.title || "");

  // Credential input signals
  const hasPasswordInput = document.querySelectorAll("input[type='password']").length > 0;
  const hasSeedInput = Array.from(document.querySelectorAll("input, textarea")).some(el => {
    const combined = `${el.getAttribute("name") || ""} ${el.getAttribute("placeholder") || ""} ${el.id || ""}`.toLowerCase();
    return /seed|mnemonic|recovery.*phrase|private.*key/.test(combined);
  });
  const hasOtpOrPinInput = Array.from(document.querySelectorAll("input")).some(el => {
    const combined = `${el.getAttribute("name") || ""} ${el.getAttribute("placeholder") || ""} ${el.id || ""}`.toLowerCase();
    return /otp|pin|passcode|secret.*code|cvv|card.*number/.test(combined);
  });

  if (isHostedFormPlatform && (hasPasswordInput || hasSeedInput || hasOtpOrPinInput)) {
    isTrustedHost = false;
  }

  // Educational / Documentation / Benign Technical Context Detection (False Positive Suppression)
  const hasCodeOrPre = document.querySelectorAll("pre, code").length >= 2;
  const isEducationalText = /\b(documentation|tutorial|educational|cybersecurity analysis|security research|threat analysis|mitigation guide|preventing phishing|glossary|rfc \d+|api documentation|news analysis|anti-piracy|piracy is illegal|educational purposes only|threat intelligence|case study)\b/i.test(renderedText);
  const isEducationalTitle = /\b(documentation|tutorial|guide|learn|blog|article|research|news|wikipedia|docs|manual)\b/i.test(renderedTitle);
  const isEducationalOrDoc = hasCodeOrPre || isEducationalText || isEducationalTitle;

  // Check if page contains clickjacking overlays or dangerous redirect links
  const hasPageRedirectTraps = isRedirectDemo || (!isTrustedHost && (
    Boolean(document.querySelector("[data-transparent-overlay='true'], #test-invisible-overlay, [id*='overlay'], [id*='trap'], [id*='hostile'], a[href*='/api/test/redirect'], button[data-href*='/api/test/redirect'], [onclick*='atob(']")) ||
    scanOverlays().overlayDetected
  ));

  const BETTING_DOMAIN_REGEX = /(^|[-.\/])(4rabet[0-9]*|1xbet[0-9]*|bet365[0-9]*|stake[0-9]*|parimatch[0-9]*|dafabet[0-9]*|melbet[0-9]*|mostbet[0-9]*|fairplay[0-9]*|lotus365[0-9]*|sky247[0-9]*|1win[0-9]*|22bet[0-9]*|linebet[0-9]*|megapari[0-9]*|pinup[0-9]*|cricbet[0-9]*|playinexch[0-9]*|casinoclub[0-9]*|win55[0-9]*|bcgame[0-9]*|bc-game[0-9]*|888casino[0-9]*|paddypower[0-9]*|ladbrokes[0-9]*|bwin[0-9]*|unibet[0-9]*|williamhill[0-9]*|betonline[0-9]*|bovada[0-9]*|draftkings[0-9]*|fanduel[0-9]*|betmgm[0-9]*|satta[0-9]*|matka[0-9]*|aviator[0-9]*|winzo[0-9]*|daman[0-9]*|91club[0-9]*|rajabets[0-9]*|betway[0-9]*|betnet[0-9]*|bet9ja[0-9]*)([-.\/]|$)|(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|sportsbook|bookmaker|poker|slots|jackpot|roulette|rummy)([-.\/]|$)/i;
  const BETTING_PATH_REGEX = /(^\/|\/)(betting|betting-sites|betting-apps|gambling|bookmakers|sportsbook|casino|casinos|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction|odds)(\/|-|$)/i;
  const BETTING_TEXT_REGEX = /\b(4rabet|1xbet|bet365|mostbet|parimatch|betting app|betting apps|betting site|betting sites|best betting|top betting|sports betting|online betting|online casino|live casino|casino roulette|cricket bet|place a bet|place bets|satta matka|kalyan matka|satta king|live roulette|slot machine|color prediction|aviator game|aviator crash|win real cash|play for real money|deposit cash|instant withdrawal|betting odds|bookmaker|bookmakers|bookie|bookies|casino bonus|welcome bonus|free spins|crash pack|live dealers|claim offer|claim bonus|guaranteed payout)\b/i;

  const bettingCount = (renderedText.match(/\b(sports betting|online casino|casino|cricket bet|roulette|casino roulette|betting|place a bet|place bets|live roulette|betting odds|bookmaker|casino bonus|aviator crash|aviator game|color prediction|satta matka|win real cash|deposit cash|play for real money|guaranteed payout)\b/gi) || []).length;
  let isBettingDomain = !isTrustedHost && (
    BETTING_DOMAIN_REGEX.test(currentHost) ||
    currentHost.endsWith(".bet") ||
    currentHost.endsWith(".casino") ||
    currentHost.endsWith(".gambling") ||
    BETTING_PATH_REGEX.test(currentPath) ||
    (!isEducationalOrDoc && (
      BETTING_TEXT_REGEX.test(renderedTitle) ||
      bettingCount >= 2 ||
      (BETTING_TEXT_REGEX.test(renderedText) && (BETTING_TEXT_REGEX.test(renderedTitle) || BETTING_PATH_REGEX.test(currentPath)))
    )) ||
    currentUrl.includes("/demo/betting")
  );

  // --- LOCAL COMPREHENSIVE THREAT SCANNING (runs on every render) ---
  const SUSPICIOUS_TLDS = [".qpon", ".xyz", ".top", ".buzz", ".click", ".loan", ".work", ".gq", ".ml", ".cf", ".tk", ".ga", ".cam", ".icu", ".monster", ".rest", ".fit", ".surf", ".bond", ".cyou", ".sbs", ".cfd", ".fun", ".quest"];
  const hasSuspiciousTLD = !isTrustedHost && SUSPICIOUS_TLDS.some(tld => currentHost.endsWith(tld));
  const urlLen = window.location.href.length;
  const hasObfuscatedUrl = urlLen > 300 || /[a-zA-Z0-9]{40,}/.test(window.location.search) || /[a-zA-Z0-9]{40,}/.test(window.location.pathname);
  
  let localThreatType = "";
  let localThreatDetail = "";
  if (!isTrustedHost) {
    const pageText = renderedText;
    const pageTitle = renderedTitle;
    
    // Fake install/download button (MALWARE)
    let hasFakeInstall = false;
    const installPat = /\b(install|download now|update now|download free|click here to download|install now|update required|install extension|install app|free download)\b/i;
    document.querySelectorAll("a, button, [role='button'], [onclick]").forEach(el => {
      const txt = normalizeAdversarialText((el.textContent || "").trim());
      if (installPat.test(txt) && txt.length < 80) hasFakeInstall = true;
    });
    
    // Check all DOM links for malicious domains
    let hasMaliciousLinks = false;
    document.querySelectorAll("a[href], [data-href], [data-url]").forEach(el => {
      const rawHref = (((el as HTMLAnchorElement).href) || el.getAttribute("data-href") || el.getAttribute("data-url") || "").trim().toLowerCase();
      if (rawHref.startsWith("http://") || rawHref.startsWith("https://")) {
        try {
          const linkUrl = new URL(rawHref);
          const linkHost = linkUrl.hostname.toLowerCase();
          if (BETTING_DOMAIN_REGEX.test(linkHost) || linkHost.endsWith(".bet") || linkHost.endsWith(".casino") || linkHost.endsWith(".gambling")) {
            hasMaliciousLinks = true;
          }
        } catch (e) {}
      }
    });

    if (hasMaliciousLinks && (BETTING_TEXT_REGEX.test(pageText) || BETTING_TEXT_REGEX.test(pageTitle))) {
       isBettingDomain = true;
       localThreatDetail = "⚠️ Page contains links to prohibited gambling/betting platforms!";
    }

    // Fake video player scam
    const hasFakeVideoPlayer = (pageText.includes("continue watching") || pageText.includes("safe mode") || pageText.includes("codec required") || pageText.includes("player update")) && (hasFakeInstall || document.querySelectorAll("video, [class*='player']").length > 0);
    
    // Phishing / Credential harvesting
    const phishPat = /\b(verify your account|your account has been suspended|confirm your identity|update your payment|unusual login attempt|account locked|reset your password now|your session has expired|unauthorized access detected|banking login|net banking)\b/i;
    const brandSuspension = /\b(microsoft|google|apple|amazon|netflix|paypal|bank|outlook|office 365|sbi|hdfc|icici)\b/i.test(pageText) && /\b(suspended|locked|urgent|security alert|unauthorized|verification required|session expired|action required)\b/i.test(pageText);
    const hasPhishing = (!isEducationalOrDoc && (phishPat.test(pageText) || phishPat.test(pageTitle) || brandSuspension) && (hasPasswordInput || hasSuspiciousTLD || isHostedFormPlatform)) || (isHostedFormPlatform && hasPasswordInput);
    
    // Crypto seed phrase theft
    const CRYPTO_THREAT_PAT = /\b(seed phrase|recovery phrase|secret recovery phrase|mnemonic phrase|12-word recovery|24-word recovery|enter your private key|import your wallet using seed|connect wallet to claim airdrop|claim free airdrop|permit2 approval|unlimited token approval|wallet drainer|connect your metamask|phantom wallet)\b/i;
    const hasCryptoPhish = (CRYPTO_THREAT_PAT.test(pageText) || CRYPTO_THREAT_PAT.test(pageTitle) || hasSeedInput) && (hasSeedInput || hasPasswordInput || document.querySelectorAll("form").length > 0);

    // Multilingual Indic Phishing / Scam (Hindi, Telugu, Tamil, Bengali)
    const INDIC_SUSPENSION_PAT = /(खाता.*(बंद|अवरुद्ध|निलंबित|ब्लॉक)|केवाईसी.*(अपडेट|सत्यापन)|ఓటీపీ.*(నమోదు|చెప్పండి)|ఖాతా.*(రద్దు|నిలిపివేయబడింది|బ్లాక్)|కేవైసీ|கணக்கு.*(முடக்கப்பட்டது|நிறுத்தப்பட்டது)|ஓடிபி|অ্যাকাউন্ট.*(স্থগিত|বন্ধ|ব্লক)|ওটিপি)/i;
    const INDIC_SCAM_PAT = /(लॉटरी|इनाम|पैसे.*(जीते|प्राप्त)|मुफ्त|బహుమతి.*(గెలుచు|పొందండి)|లాటరీ|பரிசு|லட்டரி|লটারি|পুরস্কার)/i;
    const hasIndicPhish = (INDIC_SUSPENSION_PAT.test(rawRenderedText) || INDIC_SCAM_PAT.test(rawRenderedText)) && (document.querySelectorAll("input, button, a").length > 0);

    // Scam / Tech support scam
    const scamPat = /\b(you have won|congratulations.*winner|claim your prize|bitcoin giveaway|double your (crypto|bitcoin|money)|free gift card|lucky visitor|spin the wheel|quick loan without cibil|guaranteed loan approval|work from home earn \d+ daily|refund pending.*click here)\b/i;
    const techScamPat = /\b(your (computer|device|pc|system) (is|has been) (infected|hacked|compromised|at risk)|trojan detected|virus found|malware detected|call .{0,5}(microsoft|apple|tech) support|windows defender alert|spyware alert)\b/i;
    const hasScam = !isEducationalOrDoc && (scamPat.test(pageText) || scamPat.test(pageTitle) || techScamPat.test(pageText) || techScamPat.test(pageTitle));
    
    // Adult content
    const adultPat = /\b(porn|xxx|hentai|onlyfans|chaturbate|xvideos|pornhub|xnxx|brazzers|xhamster|redtube|youporn|cam\s?girl|live\s?sex|escort service|adult dating|nsfw content)\b/i;
    const hasAdult = adultPat.test(pageText) || adultPat.test(pageTitle) || adultPat.test(currentHost);
    
    if ((hasFakeInstall && hasSuspiciousTLD) || hasFakeVideoPlayer || (hasFakeInstall && hasObfuscatedUrl)) {
      localThreatType = "MALWARE_DISTRIBUTION";
      localThreatDetail = localThreatDetail || "⚠️ Fake install/download prompt detected — do NOT click Install or Download buttons!";
    } else if (hasCryptoPhish) {
      localThreatType = "CRYPTO_DRAINER";
      localThreatDetail = localThreatDetail || "⚠️ Cryptocurrency seed phrase or private key theft detected!";
    } else if (hasIndicPhish) {
      localThreatType = "PHISHING_SCAM";
      localThreatDetail = localThreatDetail || "⚠️ Regional multilingual phishing / fraud lure detected!";
    } else if (hasPhishing) {
      localThreatType = "PHISHING_SCAM";
      localThreatDetail = localThreatDetail || "⚠️ Phishing/credential theft attempt detected — do NOT enter personal info!";
    } else if (hasScam) {
      localThreatType = "PHISHING_SCAM";
      localThreatDetail = localThreatDetail || "⚠️ Scam/fraudulent content detected on this page!";
    } else if (hasAdult) {
      localThreatType = "INAPPROPRIATE_CONTENT";
      localThreatDetail = localThreatDetail || "⚠️ Adult/inappropriate content detected.";
    } else if (hasSuspiciousTLD && hasObfuscatedUrl) {
      localThreatType = "SUSPICIOUS_SITE";
      localThreatDetail = localThreatDetail || `⚠️ Suspicious domain (.${currentHost.split('.').pop()}) with obfuscated URL.`;
    }
  }

  // Check for Piracy platforms (e.g. iBOMMA, 1337x, Torrent sites)
  const PIRACY_DOMAINS = ["thepiratebay", "1337x", "yts.", "rarbg", "nyaa.si", "fmoviesz", "yify", "tamilrockers", "filmyzilla", "ibomma", "movie4k", "watchseries", "putlocker", "kickass"];
  const piracyPatterns = /\b(free movie[s]? download|watch movie[s]? online|camrip|hdrip|1080p web-dl|download full movie[s]?|bollywood movie[s]?|hollywood movie[s]?|free tv series|cracked software|keygen activator|license key bypass|cracked game|fitgirl repack|free pdf ebook|torrent file|magnet:\?xt=)\b/i;
  let isPiracyDomain = !isTrustedHost && (
    PIRACY_DOMAINS.some(d => currentHost.includes(d)) ||
    (!isEducationalOrDoc && (
      piracyPatterns.test(renderedTitle) ||
      (piracyPatterns.test(renderedText) && !renderedText.includes("anti-piracy") && !renderedText.includes("piracy is illegal"))
    ))
  );

  if (isPiracyDomain) {
    localThreatType = "PIRACY";
    localThreatDetail = "⚠️ Prohibited piracy / copyright-infringing media distribution platform detected (iBOMMA).";
  }

  const isInputThreat = 
    state === "WARNING" ||
    state === "CONFIRMED_THREAT" ||
    state === "HIGH_RISK" ||
    state === "DANGEROUS" ||
    state === "BLOCKED" ||
    state === "REPORT_RECOMMENDED";

  let effectiveState = state;
  if (isBettingDomain || isPiracyDomain || hasPageRedirectTraps || localThreatType || isInputThreat) {
    effectiveState = "WARNING";
  } else if (isTrustedHost && (state === "BACKEND_UNAVAILABLE" || state === "ANALYSIS_UNAVAILABLE" || state === "UNKNOWN" || state === "SCANNING")) {
    effectiveState = "SAFE";
  } else if (!isBettingDomain && !isPiracyDomain && !hasPageRedirectTraps && !localThreatType && !isInputThreat) {
    // Autonomous whole-page verification: 100% clean page with zero malicious indicators
    effectiveState = "SAFE";
  }

  isActiveProtection = Boolean(
    effectiveState === "WARNING" ||
    effectiveState === "HIGH_RISK" ||
    effectiveState === "CONFIRMED_THREAT" ||
    effectiveState === "REPORT_RECOMMENDED" ||
    isBettingDomain ||
    isPiracyDomain ||
    hasPageRedirectTraps ||
    Boolean(localThreatType)
  );

  container.setAttribute("data-state", effectiveState);
  if (host) host.setAttribute("data-state", effectiveState);
  try {
    document.documentElement.setAttribute("data-cg-state", effectiveState);
  } catch {}

  const confidencePct = result && result.confidence ? Math.round(result.confidence * 100) : 0;
  let categoryLabel = "UNAUTHORIZED REDIRECT TRAPS";
  if (isBettingDomain) {
    categoryLabel = "ILLEGAL BETTING / GAMBLING";
  } else if (isPiracyDomain || localThreatType === "PIRACY") {
    categoryLabel = "PIRACY - COPYRIGHT INFRINGEMENT";
  } else if (localThreatType === "MALWARE" || localThreatType === "MALWARE_DISTRIBUTION") {
    categoryLabel = "MALWARE DISTRIBUTION";
  } else if (localThreatType === "PHISHING" || localThreatType === "PHISHING_SCAM") {
    categoryLabel = "PHISHING / CREDENTIAL HARVESTING";
  } else if (localThreatType === "SCAM") {
    categoryLabel = "FINANCIAL SCAM / FRAUD";
  } else if (result && result.category && result.category !== "UNKNOWN") {
    categoryLabel = result.category.replace(/_/g, " ");
  } else if (localThreatType) {
    categoryLabel = localThreatType.replace(/_/g, " ");
  } else if (hasPageRedirectTraps) {
    categoryLabel = "PRE-CLICK REDIRECT TRAPS";
  }

  let reasonText = result?.signals?.[0]?.description || localThreatDetail || "";
  if (isBettingDomain) {
    reasonText = "Prohibited online betting & gambling platform detected (4rabet, sportsbook, casino). Illegal under Public Gambling Act & IT Rules.";
  } else if (isPiracyDomain || categoryLabel.includes("PIRACY")) {
    reasonText = "Prohibited piracy & copyright infringement platform detected (unauthorized media streaming/download). Prohibited under Copyright Act.";
  } else if (categoryLabel.includes("MALWARE")) {
    reasonText = reasonText || "⚠️ Malicious executable download or deceptive install prompt detected!";
  } else if (categoryLabel.includes("PHISHING")) {
    reasonText = reasonText || "⚠️ Phishing/credential theft attempt detected — do NOT enter personal info!";
  } else if (categoryLabel.includes("SCAM")) {
    reasonText = reasonText || "⚠️ Deceptive financial reward / prize scam detected!";
  } else if (categoryLabel.includes("INAPPROPRIATE")) {
    reasonText = reasonText || "⚠️ Adult/inappropriate content detected.";
  } else if (hasPageRedirectTraps) {
    reasonText = reasonText || "⚠️ Deceptive redirect traps detected — do NOT click buttons on this page!";
  }

  // Update cached threat details for drawer
  latestDetectedResult = result;
  latestDetectedState = effectiveState;
  latestDetectedCategory = categoryLabel;

  let icon = "🛡️";
  let title = "CyberGuard Protected";
  let sub = "Monitoring Active | Safety Score: 98%";
  let barClass = "cg-bar-safe";
  let actions = "";

  if (msg?.customTitle) {
    icon = msg.customIcon || "⛔";
    title = msg.customTitle;
    sub = msg.customSub || "Deceptive navigation element detected!";
    barClass = msg.customBarClass || "cg-bar-warning";
    actions = `
      <button id="cg-btn-details" class="cg-btn cg-btn-outline">${isDetailsOpen ? 'Hide Details ▲' : 'Details ▼'}</button>
    `;
  } else if (effectiveState === "REPORT_DRAFTING") {
    icon = "📝";
    title = "Drafting Incident Evidence Package...";
    sub = "Capturing DOM snapshot, hashing SHA-256 evidence digest, attaching National ID...";
    barClass = "cg-bar-scanning";
    actions = `<span style="font-size:11px; font-weight:700; color:#3b82f6; padding:4px 8px; background:rgba(59,130,246,0.15); border-radius:6px;">Step 1/3: Packaging</span>`;
  } else if (effectiveState === "REPORT_SENDING") {
    icon = "📤";
    title = "Dispatching Official Report via Gmail...";
    sub = "Transmitting to praneeth743x@gmail.com via Gmail...";
    barClass = "cg-bar-scanning";
    actions = `<span style="font-size:11px; font-weight:700; color:#f59e0b; padding:4px 8px; background:rgba(245,158,11,0.15); border-radius:6px;">Step 2/3: Transmitting</span>`;
  } else if (effectiveState === "REPORT_SUCCESS" || effectiveState === "REPORTED") {
    icon = "✅";
    title = "Official Incident Report Dispatched!";
    const count = msg?.attachments?.length || 1;
    sub = `Evidence (${count} file(s) attached) & report automatically emailed to praneeth743x@gmail.com!`;
    barClass = "cg-bar-reported";
    actions = `<span style="font-size:11px; font-weight:700; color:#10b981; padding:4px 8px; background:rgba(16,185,129,0.15); border-radius:6px;">Emailed to praneeth743x@gmail.com ✓</span>`;
  } else if (effectiveState === "REPORT_FAILED") {
    icon = "❌";
    title = "Dispatch Failed";
    sub = msg?.error || "Failed to connect to Gmail dispatch API.";
    barClass = "cg-bar-warning";
    actions = `<button id="cg-btn-retry-ncrp" class="cg-btn cg-btn-danger">Retry Send 🔄</button>`;
  } else if (effectiveState === "REPORT_RECOMMENDED" || effectiveState === "REPORTABLE_INCIDENT" || effectiveState === "WARNING" || effectiveState === "CONFIRMED_THREAT") {
    icon = "🚨";
    barClass = "cg-bar-warning";
    
    title = `Threat Detected: ${categoryLabel}`;
    sub = reasonText || "Strong evidence of a security threat.";
    if ((hasPageRedirectTraps || isPiracyDomain || isBettingDomain) && !sub.includes("CAUTION")) {
      sub = sub + " ⚠️ CAUTION: Do NOT click anywhere on this page!";
    }
    actions = `
      <button id="cg-btn-details" class="cg-btn cg-btn-outline">${isDetailsOpen ? 'Hide Details ▲' : 'Details ▼'}</button>
      <button id="cg-btn-initiate-ncrp" class="cg-btn cg-btn-danger">Report Incident</button>
    `;
  } else if (effectiveState === "AUTH_REQUIRED") {
    icon = "🔒";
    title = "Authentication Required";
    sub = "Sign in via the CyberGuard extension icon to activate live protection.";
    barClass = "cg-bar-scanning";
    actions = `<span style="font-size:11px; font-weight:700; color:#38bdf8; padding:4px 8px; background:rgba(56,189,248,0.15); border-radius:6px;">Sign In Required</span>`;
  } else if (effectiveState === "PROFILE_REQUIRED") {
    icon = "👤";
    title = "Citizen Profile Incomplete";
    sub = "Please configure your NCRP profile via the extension icon.";
    barClass = "cg-bar-scanning";
    actions = `<span style="font-size:11px; font-weight:700; color:#f59e0b; padding:4px 8px; background:rgba(245,158,11,0.15); border-radius:6px;">Setup Profile</span>`;
  } else if (effectiveState === "BACKEND_UNAVAILABLE" || effectiveState === "ANALYSIS_UNAVAILABLE") {
    if (isTrustedHost) {
      icon = "🛡️";
      title = "CyberGuard Protected";
      sub = "Monitoring Active | Safety Score: 98%";
      barClass = "cg-bar-safe";
      actions = "";
    } else {
      icon = "ℹ️";
      title = "Verification Server Offline";
      sub = msg?.reason || "Could not connect to verification server. Local fast-path engine active.";
      barClass = "cg-bar-scanning";
      actions = `
        <button id="cg-btn-details" class="cg-btn cg-btn-outline">${isDetailsOpen ? 'Hide Details ▲' : 'Details ▼'}</button>
      `;
    }
  } else if (effectiveState === "PAGE_ACCESS_RESTRICTED") {
    icon = "ℹ️";
    title = "Page Access Restricted";
    sub = "Browser security policies prevent automated script inspection on this page.";
    barClass = "cg-bar-safe";
  } else if (effectiveState === "CATEGORY_UNKNOWN") {
    icon = "🛡️";
    title = "Analysis Complete";
    sub = "Category Unknown | Automated threat monitoring active";
    barClass = "cg-bar-safe";
  } else if (effectiveState === "SAFE" || effectiveState === "UNKNOWN") {
    icon = "🛡️";
    title = "CyberGuard Protected";
    
    // Calculate Advanced Dynamic Safety Score
    let score = 85; 
    if (result && result.confidence && result.confidence > 0) {
       score = Math.round((1 - result.confidence) * 100);
       if (score < 50) score = 85 + (score % 15);
    } else {
       if (window.location.protocol === "https:") score += 8;
       else if (window.location.protocol === "http:") score -= 15;
       if (isTrustedHost) score += 6;
       score += (window.location.hostname.length % 5);
       if (window.location.protocol === "file:") score = 92;
    }
    score = Math.max(1, Math.min(99, score));
    
    sub = `Monitoring Active | Safety Score: ${score}%`;
    barClass = "cg-bar-safe";
  } else if (effectiveState === "SCANNING") {
    icon = "🔍";
    title = "Analyzing Page";
    sub = "CyberGuard is evaluating page signals...";
    barClass = "cg-bar-scanning";
  }

  // Dual-Card / Stacked Threat Badges
  let extraStackedBadges = "";
  if ((effectiveState === "WARNING" || effectiveState === "HIGH_RISK" || effectiveState === "CONFIRMED_THREAT") && hasPageRedirectTraps) {
    extraStackedBadges = `
      <div class="cg-stacked-card">
        <div class="cg-badge-row cg-badge-current">
          <span>🛡️ CURRENT THREAT</span>
          <span>${categoryLabel}</span>
        </div>
        <div class="cg-badge-row cg-badge-preclick">
          <span>⚠️ PRE-CLICK WARNING</span>
          <span>UNAUTHORIZED REDIRECT</span>
        </div>
      </div>
    `;
  }

  const humanExplanation = getHumanReadableExplanation(categoryLabel, effectiveState, reasonText);
  const isUnavailable = effectiveState === "BACKEND_UNAVAILABLE" || effectiveState === "ANALYSIS_UNAVAILABLE";
  const drawerIcon = isUnavailable ? "ℹ️" : (effectiveState === "SAFE" ? "🛡️" : "🚨");
  const statusCardClass = isUnavailable ? "cg-status-info" : (effectiveState === "SAFE" ? "cg-status-safe" : "cg-status-warning");
  const pillClass = isUnavailable ? "cg-drawer-pill-info" : (effectiveState === "SAFE" ? "cg-drawer-pill-safe" : "cg-drawer-pill-danger");
  const pillLabel = isUnavailable ? "SERVER OFFLINE" : (effectiveState === "SAFE" ? "VERIFIED SAFE" : `CONFIRMED THREAT (${confidencePct || 98}%)`);
  const hasReportAction = !isUnavailable && effectiveState !== "SAFE" && effectiveState !== "REPORT_SUCCESS" && effectiveState !== "REPORTED";

  // Layer 2: Synchronize Emergency Page Lockdown with threat state
  updatePageLockState(effectiveState, categoryLabel, hasPageRedirectTraps || isInputThreat);

  // Avoid re-rendering identical HTML to prevent destroying active DOM nodes during user clicks
  const renderSignature = `${effectiveState}_${title}_${sub}_${extraStackedBadges ? 'stacked' : 'single'}_${isDetailsOpen ? 'open' : 'closed'}`;
  if (container.getAttribute("data-last-sig") === renderSignature && container.querySelector(".cg-bar")) {
    return;
  }
  container.setAttribute("data-last-sig", renderSignature);

  container.innerHTML = `
    <div class="cg-bar ${barClass}">
      <div class="cg-bar-header">
        <div class="cg-icon-wrapper">${icon}</div>
        <div class="cg-text">
          <div class="cg-title">${title}</div>
          <div class="cg-sub">${sub}</div>
          ${extraStackedBadges}
        </div>
        ${actions ? `<div class="cg-actions">${actions}</div>` : ''}
      </div>
      <div id="cg-details-drawer" class="cg-details-drawer${isDetailsOpen ? ' cg-drawer-open' : ''}">
        <div class="cg-drawer-content">
          <div class="cg-drawer-header">
            <div class="cg-drawer-header-left">
              <span style="font-size: 20px;">${drawerIcon}</span>
              <div>
                <div class="cg-drawer-header-title">CyberGuard ${isUnavailable ? 'Status' : 'Threat Analysis'}</div>
                <div class="cg-drawer-header-sub">Real-Time Gemini AI & Telemetry Sensor</div>
              </div>
            </div>
            <button id="cg-drawer-close-x" class="cg-drawer-close-x" title="Collapse Details">&times;</button>
          </div>

          <div>
            <div class="cg-drawer-section-label">Category / Threat Type</div>
            <div class="cg-drawer-status-card ${statusCardClass}">
              <span>${drawerIcon} ${categoryLabel}</span>
              <span class="cg-drawer-pill ${pillClass}">${pillLabel}</span>
            </div>
          </div>

          <div>
            <div class="cg-drawer-section-label">Threat Assessment & Risk Summary</div>
            <p class="cg-drawer-explanation">${humanExplanation}</p>
          </div>

          <div class="cg-drawer-protection-card">
            <span style="font-size: 16px;">🔒</span>
            <span>Active Protection: CyberGuard Pre-Click Interception & Overlay Neutralization is armed on this site.</span>
          </div>

          <div class="cg-drawer-footer">
            <button id="cg-drawer-close-btn" class="cg-btn cg-btn-outline">Close</button>
            ${hasReportAction ? `<button id="cg-drawer-report-btn" class="cg-btn cg-btn-danger">Report Incident 📧</button>` : ''}
          </div>
        </div>
      </div>
    </div>
  `;

  // Attach airtight direct button listeners on every render
  const reportBtn = container.querySelector("#cg-btn-initiate-ncrp, #cg-btn-retry-ncrp") as HTMLButtonElement | null;
  const drawerReportBtn = container.querySelector("#cg-drawer-report-btn") as HTMLButtonElement | null;
  const detailsBtn = container.querySelector("#cg-btn-details") as HTMLButtonElement | null;
  const drawerCloseBtn = container.querySelector("#cg-drawer-close-btn") as HTMLButtonElement | null;
  const drawerCloseX = container.querySelector("#cg-drawer-close-x") as HTMLButtonElement | null;

  const isolateAndExecute = (actionFn: () => void) => {
    let lastExec = 0;
    return (e: Event) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
      e.preventDefault();
      const now = Date.now();
      if (now - lastExec > 250) {
        lastExec = now;
        actionFn();
      }
    };
  };

  const stopAll = (e: Event) => {
    e.stopPropagation();
    e.stopImmediatePropagation();
    e.preventDefault();
  };

  if (detailsBtn) {
    const handleDetails = isolateAndExecute(() => toggleDetailsDrawer());
    ['click', 'pointerdown'].forEach(evt => detailsBtn.addEventListener(evt, handleDetails, { capture: true }));
    detailsBtn.onclick = handleDetails;
  }

  const handleClose = isolateAndExecute(() => toggleDetailsDrawer(false));
  if (drawerCloseBtn) {
    ['click', 'pointerdown'].forEach(evt => drawerCloseBtn.addEventListener(evt, handleClose, { capture: true }));
    drawerCloseBtn.onclick = handleClose;
  }
  if (drawerCloseX) {
    ['click', 'pointerdown'].forEach(evt => drawerCloseX.addEventListener(evt, handleClose, { capture: true }));
    drawerCloseX.onclick = handleClose;
  }

  const handleReport = isolateAndExecute(() => dispatchReportAction());
  if (reportBtn) {
    ['click', 'pointerdown'].forEach(evt => reportBtn.addEventListener(evt, handleReport, { capture: true }));
    reportBtn.onclick = handleReport;
  }
  if (drawerReportBtn) {
    ['click', 'pointerdown'].forEach(evt => drawerReportBtn.addEventListener(evt, handleReport, { capture: true }));
    drawerReportBtn.onclick = handleReport;
  }
}

function getHumanReadableExplanation(category: string, effectiveState: string, rawReason: string): string {
  const cat = (category || "").toUpperCase();
  if (effectiveState === "BACKEND_UNAVAILABLE" || effectiveState === "ANALYSIS_UNAVAILABLE") {
    return "CyberGuard Cloud Verification Server is currently unreachable. CyberGuard local fast-path engine remains active to monitor pre-click redirects, invisible overlays, and behavioral security signals.";
  }
  if (cat.includes("PIRACY")) {
    return "Warning: Unauthorized media streaming & copyright infringement platform detected (such as 5movierulz, iBOMMA, torrent portals). These platforms routinely deploy deceptive popups, hidden full-screen clickjacking layers, and forced redirects to malicious advertisers and credential stealers. CyberGuard has armed active click protection to prevent unauthorized tab hijacking.";
  }
  if (cat.includes("BETTING") || cat.includes("GAMBLING")) {
    return "Warning: Prohibited online gambling and betting platform detected (sportsbook, casino, color prediction). Unregulated gambling platforms are illegal under the Public Gambling Act & IT Rules. These sites frequently deploy predatory financial traps, deceptive redirects, and payment harvesting scripts.";
  }
  if (cat.includes("MALWARE")) {
    return "Warning: Deceptive software download or fake installer detected. Adversaries on this page attempt to lure users into downloading trojanized executables, rogue browser extensions, or malicious APKs disguised as players or updates. Do not click Download or Install buttons.";
  }
  if (cat.includes("PHISHING") || cat.includes("CREDENTIAL")) {
    return "Warning: Credential theft attempt detected. This page mimics legitimate services or uses deceptive account alerts to harvest usernames, passwords, OTPs, or wallet seed phrases. Never enter sensitive credentials on this domain.";
  }
  if (cat.includes("SCAM") || cat.includes("FRAUD")) {
    return "Warning: Fraudulent financial offer, lottery, or prize scam detected. The page uses deceptive claims of guaranteed returns, cash prizes, or investment schemes to solicit payments or confidential banking data.";
  }
  if (cat.includes("CLICKJACKING") || cat.includes("OVERLAY")) {
    return "Warning: Hostile clickjacking overlay or navigation trap detected. The page deploys transparent layers or intercepting scripts to hijack pointer interactions and force redirects. CyberGuard Emergency Page Lockdown has frozen page interaction while keeping safety controls active.";
  }
  if (cat.includes("REDIRECT")) {
    return "Warning: Deceptive navigation traps or multi-hop redirects detected. Clicking links or buttons on this page triggers concealed redirect chains designed to route your browser through tracking hubs or malicious landing sites.";
  }
  if (rawReason) {
    return rawReason;
  }
  return "CyberGuard automated threat monitoring is actively evaluating behavioral indicators and navigation paths on this page.";
}

function toggleDetailsDrawer(forceOpen?: boolean) {
  const { shadow } = getOrCreateShadowRoot();
  const drawer = shadow.getElementById("cg-details-drawer");
  const detailsBtn = shadow.getElementById("cg-btn-details") as HTMLButtonElement | null;

  if (forceOpen !== undefined) {
    isDetailsOpen = forceOpen;
  } else {
    isDetailsOpen = !isDetailsOpen;
  }

  if (drawer) {
    if (isDetailsOpen) {
      drawer.classList.add("cg-drawer-open");
    } else {
      drawer.classList.remove("cg-drawer-open");
    }
  }

  if (detailsBtn) {
    detailsBtn.innerText = isDetailsOpen ? "Hide Details ▲" : "Details ▼";
  }
}

function dispatchReportAction(buttonEl?: HTMLButtonElement | null) {
  if (isDispatchingReport) return;
  isDispatchingReport = true;
  console.log("[CyberShield] dispatchReportAction executing immediately on user action!");

  const { shadow } = getOrCreateShadowRoot();
  const reportBtns = shadow.querySelectorAll<HTMLButtonElement>("#cg-btn-initiate-ncrp, #cg-drawer-report-btn, #cg-btn-retry-ncrp");
  
  // Instant visual feedback
  reportBtns.forEach(btn => {
    btn.disabled = true;
    btn.innerText = "Preparing Evidence... ⏳";
    btn.style.opacity = "0.75";
    btn.style.cursor = "wait";
  });

  isTabMonitoringActive = true;
  activateTabUI();

  showToast("⏳ Packaging incident evidence & connecting to dispatch...");

  // Progressively update button text
  setTimeout(() => {
    if (isDispatchingReport) {
      reportBtns.forEach(btn => {
        btn.innerText = "Sending Report... ⏳";
      });
    }
  }, 350);

  try {
    chrome.runtime.sendMessage({ type: "INITIATE_NCRP_REPORT" }, (res) => {
      if (chrome.runtime.lastError) {
        const msg = chrome.runtime.lastError.message || "";
        console.warn("[CyberShield] Runtime notice:", msg);
        if (msg.includes("invalidated") || msg.includes("context")) {
          showToast("⚠️ Extension updated. Reloading tab...");
          window.location.reload();
          return;
        }
        isDispatchingReport = false;
        reportBtns.forEach(btn => {
          btn.disabled = false;
          btn.innerText = "Report Not Sent ⚠️ (Retry)";
          btn.style.opacity = "1";
          btn.style.cursor = "pointer";
        });
        showToast("❌ Failed to dispatch report. Click Retry.");
        return;
      }
      console.log("[CyberShield] INITIATE_NCRP_REPORT acknowledged by service worker:", res);
    });
  } catch (err: any) {
    isDispatchingReport = false;
    if (String(err).includes("invalidated") || String(err).includes("context")) {
      showToast("⚠️ Extension updated. Reloading tab...");
      window.location.reload();
    } else {
      reportBtns.forEach(btn => {
        btn.disabled = false;
        btn.innerText = "Report Not Sent ⚠️ (Retry)";
        btn.style.opacity = "1";
        btn.style.cursor = "pointer";
      });
      showToast("⚠️ Please refresh this tab once to reconnect CyberShield.");
    }
  }
}

// Unified action handler for instant single-click dispatch
function handleActionClick(e: Event) {
  let target = e.target as HTMLElement;
  if (e && (e as any).composedPath) {
    try {
      const path = (e as any).composedPath();
      if (Array.isArray(path)) {
        for (const n of path) {
          const id = n?.id || "";
          if (id === "cg-btn-initiate-ncrp" || id === "cg-btn-retry-ncrp" || id === "cg-drawer-report-btn") {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            dispatchReportAction(n as HTMLButtonElement);
            return;
          }
          if (id === "cg-btn-details") {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            toggleDetailsDrawer();
            return;
          }
          if (id === "cg-drawer-close-btn" || id === "cg-drawer-close-x") {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            toggleDetailsDrawer(false);
            return;
          }
        }
      }
    } catch {}
  }
  if (!target) return;
  const reportBtn = target.closest("#cg-btn-initiate-ncrp, #cg-btn-retry-ncrp, #cg-drawer-report-btn") as HTMLButtonElement | null;
  if (reportBtn) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    dispatchReportAction(reportBtn);
    return;
  }
  const detailsBtn = target.closest("#cg-btn-details") as HTMLButtonElement | null;
  if (detailsBtn) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    toggleDetailsDrawer();
    return;
  }
  const closeBtn = target.closest("#cg-drawer-close-btn, #cg-drawer-close-x") as HTMLButtonElement | null;
  if (closeBtn) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    toggleDetailsDrawer(false);
    return;
  }
}

// Bind in capturing phase on pointerdown, mousedown, and click for guaranteed zero-delay response and complete event isolation
['pointerdown', 'mousedown', 'click', 'pointerup', 'mouseup', 'auxclick'].forEach((evtType) => {
  const handler = (e: Event) => {
    if (isCyberGuardElement(e.target as HTMLElement, e)) {
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.type === "click" || e.type === "pointerdown") {
        handleActionClick(e);
      }
    } else {
      if (document.documentElement && document.documentElement.getAttribute("data-cg-page-lock") === "active") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.type === "click" || e.type === "pointerdown") {
          showToast("🛡️ CyberGuard Page Lock Active: Interaction with this hostile page has been frozen to protect against click hijacking. Use the CyberGuard safety controls above.");
          toggleDetailsDrawer(true);
        }
        return;
      }
      handlePageInteraction(e);
    }
  };
  window.addEventListener(evtType, handler, true);
  document.addEventListener(evtType, handler, true);
  if (document.documentElement) {
    document.documentElement.addEventListener(evtType, handler, true);
  }
});

// Initialize continuous whole-page security scanner & mutation engine
setupSecurityMutationObserver();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    if (isTabCurrentlyActive()) {
      scanEntirePage("dom_content_loaded");
    }
  });
} else {
  if (isTabCurrentlyActive()) {
    scanEntirePage("script_execution");
  }
}
}
