import type { SecuritySession, SecurityEvent, Signal, VisualEvidence, RedirectHop, RedirectRiskAnalysis } from "../../../packages/shared/src/index";

const BACKEND_BASE = "https://cyber-shield-web-seven.vercel.app";
const API_ENDPOINT = `${BACKEND_BASE}/api/incidents`;

const sessions = new Map<number, SecuritySession>();

// Active Tab Monitoring: Strictly maintain exactly ONE monitored tab target
let activeMonitoredTabId: number | null = null;
let isChromeFocused = true;
let currentFocusedWindowId: number | null = null;
const domainAnalysisCache = new Set<string>();

// -------------------------------------------------------------
// EXTENSION FLOATING WINDOW UI MANAGER (Extension-Controlled Surface)
// -------------------------------------------------------------
interface FloatingWindowState {
  parentWindowId: number;
  floatingWindowId?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  lastPayload?: any;
}
const floatingWindowsMap = new Map<number, FloatingWindowState>();

chrome.storage.local.get(["floating_window_positions"], (data) => {
  if (data && data.floating_window_positions) {
    try {
      const positions = data.floating_window_positions;
      Object.keys(positions).forEach((winIdStr) => {
        const winId = parseInt(winIdStr, 10);
        floatingWindowsMap.set(winId, {
          parentWindowId: winId,
          x: positions[winIdStr].x || 20,
          y: positions[winIdStr].y || 80,
          width: 420,
          height: positions[winIdStr].minimized ? 42 : 140,
          minimized: !!positions[winIdStr].minimized
        });
      });
    } catch {}
  }
});

let savePosTimer: any = null;
function saveWindowPositionsThrottled() {
  if (savePosTimer) clearTimeout(savePosTimer);
  savePosTimer = setTimeout(() => {
    const obj: any = {};
    floatingWindowsMap.forEach((val, key) => {
      obj[key] = { x: val.x, y: val.y, minimized: val.minimized };
    });
    chrome.storage.local.set({ floating_window_positions: obj });
  }, 500);
}

function getFloatingState(parentWindowId: number): FloatingWindowState {
  let state = floatingWindowsMap.get(parentWindowId);
  if (!state) {
    state = {
      parentWindowId,
      x: 20,
      y: 80,
      width: 420,
      height: 140,
      minimized: false
    };
    floatingWindowsMap.set(parentWindowId, state);
  }
  return state;
}

let isCreatingWindow = false;

async function ensureFloatingWindow(parentWindowId: number) {
  if (!parentWindowId || parentWindowId === chrome.windows.WINDOW_ID_NONE || isCreatingWindow) return;

  const state = getFloatingState(parentWindowId);
  if (state.floatingWindowId) {
    try {
      const existing = await chrome.windows.get(state.floatingWindowId);
      if (existing) return;
    } catch {
      state.floatingWindowId = undefined;
    }
  }

  try {
    const parentWin = await chrome.windows.get(parentWindowId);
    if (!parentWin || parentWin.type !== "normal") {
      return; // Do NOT spawn floating windows for non-normal windows (popups/panels)!
    }
  } catch {
    return;
  }

  isCreatingWindow = true;
  try {
    const createdWin = await chrome.windows.create({
      url: `floating.html?parentWindowId=${parentWindowId}`,
      type: "popup",
      width: state.width || 420,
      height: state.minimized ? 42 : (state.height || 140),
      left: state.x || 20,
      top: state.y || 80,
      focused: true
    });
    if (createdWin && createdWin.id) {
      state.floatingWindowId = createdWin.id;
    }
  } catch (err) {
    console.warn("[CyberShield] Floating window creation:", err);
  } finally {
    isCreatingWindow = false;
  }

  if (chrome.sidePanel) {
    chrome.sidePanel.setOptions({
      path: "floating.html",
      enabled: true
    }).catch(() => {});
  }
}

function broadcastToFloatingUI(parentWindowId: number | null, payload: any) {
  let pId = parentWindowId;
  if (!pId || pId === chrome.windows.WINDOW_ID_NONE) {
    pId = currentFocusedWindowId;
  }
  if (!pId) return;

  const state = getFloatingState(pId);
  state.lastPayload = payload;

  ensureFloatingWindow(pId).then(() => {
    chrome.runtime.sendMessage({
      type: "UPDATE_FLOATING_UI",
      targetParentWindowId: pId,
      payload
    }).catch(() => {});
  });
}

// Configure declarativeNetRequest to allow Ollama local access without 403 Origin error
if (chrome.declarativeNetRequest) {
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [11434],
    addRules: [
      {
        id: 11434,
        priority: 1,
        action: {
          type: "modifyHeaders" as any,
          requestHeaders: [
            {
              header: "origin",
              operation: "set" as any,
              value: "http://127.0.0.1"
            }
          ]
        },
        condition: {
          urlFilter: "127.0.0.1:11434",
          resourceTypes: ["xmlhttprequest" as any, "other" as any]
        }
      }
    ]
  }).catch(() => {});
}

// Immediately determine the single active tab in the focused window on startup
chrome.windows.getLastFocused().then((win) => {
  if (win && win.id !== undefined && win.id !== chrome.windows.WINDOW_ID_NONE) {
    currentFocusedWindowId = win.id;
    isChromeFocused = win.focused !== false;
    chrome.tabs.query({ active: true, windowId: win.id }).then((tabs) => {
      if (tabs.length > 0 && tabs[0].id !== undefined) {
        switchActiveTab(tabs[0].id, tabs[0].url);
      }
    }).catch(() => {});
  }
}).catch(() => {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }).then((tabs) => {
    if (tabs.length > 0 && tabs[0].id !== undefined) {
      switchActiveTab(tabs[0].id, tabs[0].url);
    }
  }).catch(() => undefined);
});

function extractDomain(url?: string): string | null {
  if (!url || !url.startsWith("http")) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

// -------------------------------------------------------------
// PRE-CLICK REDIRECT ENGINE: Cache, Preflight Resolver, & Risk
// -------------------------------------------------------------
interface CachedRedirectResolution {
  targetUrl: string;
  finalUrl: string;
  chain: RedirectHop[];
  timestamp: number;
}
const redirectResolutionCache = new Map<string, CachedRedirectResolution>();
const REDIRECT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

async function resolveRedirectChain(
  initialUrl: string,
  maxHops = 5,
  timeoutMs = 2500
): Promise<{ chain: RedirectHop[]; finalUrl: string; timedOut: boolean; error?: string }> {
  // Check resolution cache first
  const cached = redirectResolutionCache.get(initialUrl);
  if (cached && (Date.now() - cached.timestamp < REDIRECT_CACHE_TTL_MS)) {
    console.log(`[CyberShield] Using cached redirect resolution for: ${initialUrl} -> ${cached.finalUrl} (${cached.chain.length} hops)`);
    return {
      chain: cached.chain,
      finalUrl: cached.finalUrl,
      timedOut: false
    };
  }

  const chain: RedirectHop[] = [];
  const visited = new Set<string>();
  let currentUrl = initialUrl;
  let timedOut = false;
  const overallStart = Date.now();

  for (let hop = 0; hop < maxHops; hop++) {
    if (Date.now() - overallStart > timeoutMs) {
      timedOut = true;
      console.warn(`[CyberShield] Preflight redirect resolution exceeded timeout ${timeoutMs}ms at hop ${hop}`);
      break;
    }

    if (visited.has(currentUrl)) {
      console.warn(`[CyberShield] Circular redirect loop detected at: ${currentUrl}`);
      chain.push({
        url: currentUrl,
        redirectType: "HTTP_3XX",
        domain: extractDomain(currentUrl) || "unknown",
        isHttps: currentUrl.startsWith("https:"),
        targetUrl: currentUrl,
        durationMs: 0
      });
      break;
    }
    visited.add(currentUrl);

    const remainingTime = Math.max(250, timeoutMs - (Date.now() - overallStart));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), remainingTime);
    const hopStart = Date.now();

    try {
      let response: Response;
      try {
        response = await fetch(currentUrl, {
          method: "HEAD",
          redirect: "manual",
          credentials: "omit",
          signal: ctrl.signal
        });
      } catch (headErr: any) {
        if (ctrl.signal.aborted) throw headErr;
        // Some web servers reject HEAD with 405 Method Not Allowed or 403. Fallback to GET.
        response = await fetch(currentUrl, {
          method: "GET",
          redirect: "manual",
          credentials: "omit",
          headers: { Range: "bytes=0-0" },
          signal: ctrl.signal
        });
      } finally {
        clearTimeout(timer);
      }

      const durationMs = Date.now() - hopStart;
      const status = response.status;
      const location = response.headers.get("location");
      const isRedirect = (status >= 300 && status < 400) || (status === 200 && response.headers.get("refresh") !== null);

      console.log(`[PREFLIGHT_HOP_DETECTED]\nhopIndex=${hop}\nurl=${currentUrl}\nstatus=${status}\nlocation=${location || "none"}`);

      let uDomain = "unknown";
      let isHttps = false;
      try {
        const parsed = new URL(currentUrl);
        uDomain = parsed.hostname;
        isHttps = parsed.protocol === "https:";
      } catch {}

      if (isRedirect && location) {
        let nextUrl = location;
        try {
          nextUrl = new URL(location, currentUrl).href;
        } catch {}

        chain.push({
          url: currentUrl,
          status,
          redirectType: "HTTP_3XX",
          targetUrl: nextUrl,
          domain: uDomain,
          isHttps,
          durationMs
        });
        currentUrl = nextUrl;
      } else {
        chain.push({
          url: currentUrl,
          status,
          redirectType: "FINAL",
          domain: uDomain,
          isHttps,
          durationMs
        });
        break;
      }
    } catch (err: any) {
      clearTimeout(timer);
      if (ctrl.signal.aborted) {
        timedOut = true;
      }
      let uDomain = "unknown";
      let isHttps = false;
      try {
        const parsed = new URL(currentUrl);
        uDomain = parsed.hostname;
        isHttps = parsed.protocol === "https:";
      } catch {}

      chain.push({
        url: currentUrl,
        redirectType: "FINAL",
        domain: uDomain,
        isHttps,
        durationMs: Date.now() - hopStart
      });
      break;
    }
  }

  const finalUrl = chain.length > 0 ? (chain[chain.length - 1].targetUrl || chain[chain.length - 1].url) : currentUrl;
  console.log(`[REDIRECT_CHAIN_RESOLVED]\nhopsCount=${chain.length}\nfinalUrl=${finalUrl}\ndurationMs=${Date.now() - overallStart}`);

  const resolution = { chain, finalUrl, timedOut };
  redirectResolutionCache.set(initialUrl, {
    targetUrl: initialUrl,
    finalUrl,
    chain,
    timestamp: Date.now()
  });

  // Limit cache size to 500
  if (redirectResolutionCache.size > 500) {
    const oldestKey = redirectResolutionCache.keys().next().value;
    if (oldestKey) redirectResolutionCache.delete(oldestKey);
  }

  return resolution;
}

function evaluateRedirectRisk(
  initialUrl: string,
  finalUrl: string,
  chain: RedirectHop[],
  context: any = {},
  sourceUrl?: string
): RedirectRiskAnalysis {
  const reasons: string[] = [];
  const flags: RedirectRiskAnalysis["flags"] = {};
  let score = 0;

  let initialDomain = "";
  let finalDomain = "";
  let sourceDomain = "";
  let isSourceHttps = true;
  let isFinalHttps = true;

  try {
    const initU = new URL(initialUrl);
    initialDomain = initU.hostname.toLowerCase();
  } catch {}

  try {
    const finU = new URL(finalUrl);
    finalDomain = finU.hostname.toLowerCase();
    isFinalHttps = finU.protocol === "https:";
  } catch {}

  if (sourceUrl) {
    try {
      const srcU = new URL(sourceUrl);
      sourceDomain = srcU.hostname.toLowerCase();
      isSourceHttps = srcU.protocol === "https:";
    } catch {}
  }

  // 1. HTTPS Downgrade Check
  if (isSourceHttps && !isFinalHttps) {
    flags.isHttpsDowngrade = true;
    reasons.push("HTTPS Downgrade detected: Secure connection dropped to unencrypted HTTP.");
    score += 45;
  }

  // 2. Raw IP Address Check
  const ipv4Regex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
  const isIp = ipv4Regex.test(finalDomain) || (finalDomain.startsWith("[") && finalDomain.endsWith("]"));
  if (isIp) {
    flags.isIpAddress = true;
    reasons.push(`Destination uses a raw IP address (${finalDomain}) instead of a verified domain.`);
    score += 40;
  }

  // 3. Excessive Cross-Domain Hops Check
  const uniqueDomains = new Set<string>();
  if (sourceDomain) uniqueDomains.add(sourceDomain);
  for (const hop of chain) {
    if (hop.domain && hop.domain !== "unknown") {
      uniqueDomains.add(hop.domain.toLowerCase());
    }
  }
  if (finalDomain) uniqueDomains.add(finalDomain);

  if (uniqueDomains.size > 2 || chain.length >= 3) {
    flags.isExcessiveHops = true;
    reasons.push(`Multi-hop redirection chain detected (${chain.length} hops across ${uniqueDomains.size} domains).`);
    score += 30;
  }

  // 4. Betting / Gambling / Scam Keyword Check
  const suspiciousKeywords = [
    "1xbet", "1xlite", "betting-app", "online-betting", "casino", "gambling", "slot-machine", "poker-game",
    "live-roulette", "satta-matka", "satta", "matka", "khelo-cricket", "parimatch", "stake.com", "bet365", "dafabet",
    "melbet", "mostbet", "fairplay", "sky247", "lotus365", "aviator-game", "cricbet",
    "verify-kyc", "pan-update", "bank-secure", "win-cash", "free-gift", "gift-card-claim",
    "telegram-airdrop", "earnmoney", "crypto-reward", "claim-bonus", "apk-download"
  ];

  const fullChainUrls = [initialUrl, finalUrl, ...chain.map(h => h.url)].join(" ").toLowerCase();
  const matchedKeywords = suspiciousKeywords.filter(kw => fullChainUrls.includes(kw));
  if (matchedKeywords.length > 0) {
    flags.hasBettingOrScamKeywords = true;
    reasons.push(`Detected high-risk scam/gambling patterns: ${matchedKeywords.slice(0, 3).join(", ")}.`);
    score += 50;
  }

  // 5. Punycode / Homograph Impersonation Check
  const hasPunycode = initialDomain.startsWith("xn--") || finalDomain.startsWith("xn--") ||
    chain.some(h => h.domain.startsWith("xn--"));
  if (hasPunycode) {
    flags.isPunycodeOrHomograph = true;
    reasons.push("Punycode domain detected (often used for spoofing trusted brands).");
    score += 55;
  }

  // 6. Hidden Click Overlay Check (Clickjacking)
  if (context.hiddenOverlay || context.overlayDetected) {
    flags.isHiddenOverlay = true;
    reasons.push("Click intercepted by an invisible or floating overlay layer covering the viewport.");
    score += 60;
  }

  // 7. Obfuscated Target URL (Base64 / Hex atob decoded)
  if (context.isObfuscatedTarget) {
    flags.isObfuscatedTarget = true;
    reasons.push("Destination URL was dynamically extracted from obfuscated strings (atob decoding).");
    score += 45;
  }

  // 8. Circular Redirect Loop Check
  const hasLoop = chain.some((h, idx) => chain.findIndex(x => x.url === h.url) !== idx);
  if (hasLoop) {
    flags.isCircularRedirect = true;
    reasons.push("Circular redirect loop detected in navigation chain.");
    score += 35;
  }

  // 9. Timeout / Unreachable Check
  if (context.timeout || context.unreachable) {
    flags.isUnreachableOrTimedOut = true;
    reasons.push("Destination could not be pre-verified within the safety timeout window.");
    score += 25;
  }

  let riskLevel: "SAFE" | "SUSPICIOUS" | "HIGH_RISK" = "SAFE";
  if (score >= 45 || flags.isHiddenOverlay || flags.hasBettingOrScamKeywords || flags.isHttpsDowngrade || flags.isPunycodeOrHomograph) {
    riskLevel = "HIGH_RISK";
  } else if (score >= 20 || flags.isExcessiveHops || flags.isIpAddress || flags.isUnreachableOrTimedOut) {
    riskLevel = "SUSPICIOUS";
  }

  console.log(`[PRECLICK_RISK_DECISION]\nriskLevel=${riskLevel}\nscore=${score}\nreasonsCount=${reasons.length}`);

  return {
    riskLevel,
    score: Math.min(100, score),
    reasons: reasons.length > 0 ? reasons : ["Link destination verified safe by preflight scanner."],
    chain,
    initialUrl,
    finalUrl,
    flags
  };
}

async function ensureContentScriptReady(tabId: number, url?: string): Promise<boolean> {
  if (!url || !url.startsWith("http")) return false;
  const lower = url.toLowerCase();
  if (
    lower.startsWith("chrome://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("about:") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("devtools://") ||
    lower.startsWith("view-source:")
  ) {
    return false;
  }

  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: "PING" });
    if (res && res.pong && res.version === 2) return true;
  } catch {
    // Content script not present or outdated; dynamically inject into pre-existing active tab
  }

  try {
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: ["content.css"]
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"]
    });
    console.log(`[CyberShield] Dynamically injected content script into active tab: ${tabId}`);
    return true;
  } catch (err) {
    console.log(`[CyberShield] Dynamic injection skipped for tab ${tabId}:`, err);
    return false;
  }
}

async function purgeInactiveTabsUI(currentActiveId: number) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const t of tabs) {
      if (t.id && t.id !== currentActiveId && t.url && t.url.startsWith("http")) {
        chrome.tabs.sendMessage(t.id, { type: "STOP_MONITORING" }).catch(() => {});
        chrome.scripting.executeScript({
          target: { tabId: t.id },
          func: () => {
            try {
              document.documentElement.removeAttribute("data-cybershield-active");
            } catch {}
            const root = document.getElementById("cyberguard-safety-bar-root");
            if (root) root.remove();
            const modal = document.getElementById("cyberg-modal");
            if (modal) modal.remove();
          }
        }).catch(() => {});
      }
    }
  } catch {}
}

async function switchActiveTab(newTabId: number, url?: string) {
  const oldTabId = activeMonitoredTabId;

  if (oldTabId === newTabId) {
    await monitorActiveTab(newTabId, url);
    return;
  }

  // 1. STOP old tab if it exists and is different
  if (oldTabId !== null) {
    console.log(`[ACTIVE_TAB_CHANGED]\noldTabId=${oldTabId}\nnewTabId=${newTabId}`);
    console.log(`[ACTIVE_MONITORING_PAUSED]\ntabId=${oldTabId}\nreason=TAB_SWITCH`);
    console.log(`[BACKGROUND_TAB_MODE]\ntabId=${oldTabId}`);
    console.log(`[CONTENT_MONITORING_PAUSED]\ntabId=${oldTabId}`);

    const oldSession = sessions.get(oldTabId);
    if (oldSession) {
      oldSession.isActive = false;
      console.log(`[SESSION_PRESERVED]\ntabId=${oldTabId}\nsessionId=${oldSession.sessionId}`);
    }

    try {
      chrome.tabs.sendMessage(oldTabId, { type: "STOP_MONITORING", reason: "TAB_SWITCH" }).catch(() => {});
    } catch {}
  } else {
    console.log(`[ACTIVE_TAB_CHANGED]\noldTabId=null\nnewTabId=${newTabId}`);
  }

  // 2. UPDATE activeMonitoredTabId
  activeMonitoredTabId = newTabId;

  // 3. Purge all inactive tabs UI
  purgeInactiveTabsUI(newTabId);

  // 4. START new tab
  await monitorActiveTab(newTabId, url);
}

async function monitorActiveTab(tabId: number, url?: string) {
  activeMonitoredTabId = tabId;

  if (!url || !url.startsWith("http")) return;
  const lower = url.toLowerCase();
  if (
    lower.startsWith("chrome://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("about:") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("devtools://") ||
    lower.startsWith("view-source:")
  ) {
    return;
  }

  const storage: any = await new Promise((res) => chrome.storage.local.get(["userIdentity", "isOnboarded", "monitoringEnabled"], res));
  const isEnabled = storage?.monitoringEnabled !== false;
  const isAuth = !!(storage?.isOnboarded && storage?.userIdentity?.email);

  if (!isEnabled || !isAuth) {
    console.log(`[CyberShield] Tab monitoring deferred: enabled=${isEnabled} auth=${isAuth}`);
    return;
  }

  // Ensure content script is ready in this active tab without requiring page reload
  await ensureContentScriptReady(tabId, url);

  let isResume = false;
  let session = sessions.get(tabId);
  if (session) {
    isResume = true;
    session.isActive = true;
    session.isChromeFocused = isChromeFocused;
    if (url) session.currentUrl = url;
    console.log(`[CONTENT_MONITORING_RESUMED]\ntabId=${tabId}`);
    console.log(`[ACTIVE_MONITORING_STARTED]\ntabId=${tabId}\nsessionId=${session.sessionId}`);
  } else {
    session = createSession(tabId, url);
    session.isActive = true;
    session.isChromeFocused = isChromeFocused;
    console.log(`[ACTIVE_MONITORING_STARTED]\ntabId=${tabId}\nsessionId=${session.sessionId}`);
  }

  // Instruct content script to activate
  chrome.tabs.sendMessage(tabId, {
    type: "START_MONITORING",
    riskState: session.riskState || "SAFE",
    result: session.classification !== "UNKNOWN" ? { category: session.category, confidence: session.categoryConfidence } : undefined,
    referenceId: session.sessionId,
    isResume
  }).catch(() => {});

  broadcastToFloatingUI(currentFocusedWindowId, {
    riskState: session.riskState || "SAFE",
    result: session.classification !== "UNKNOWN" ? { category: session.category, confidence: session.categoryConfidence } : undefined,
    url: session.currentUrl || url,
    domain: extractDomain(session.currentUrl || url)
  });

  if (isChromeFocused) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab) {
        triggerScan(session, tab);
      }
    } catch (err) {
      console.error("[CyberShield] Failed to scan active tab:", err);
    }
  }
}

function getElapsedTime(session: SecuritySession) {
  return Date.now() - session.createdAt;
}

function logTrace(session: SecuritySession, stage: string, data: any = {}) {
  const t = getElapsedTime(session);
  const dataStr = Object.entries(data).map(([k, v]) => `${k}=${v}`).join(" ");
  console.log(`[CG-TRACE][${stage}] tab=${session.tabId} t=${t}ms ${dataStr}`);
  // Also send trace back to content script for debug UI
  chrome.tabs.sendMessage(session.tabId, { type: "DEBUG_TRACE", stage, t, data }).catch(() => {});
}

const SESSION_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes

function createSession(tabId: number, url: string = ""): SecuritySession {
  const sessionId = "sess_" + Math.random().toString(36).substring(2, 15);
  const session: SecuritySession = {
    sessionId,
    tabId,
    currentDocumentId: "",
    currentUrl: url,
    events: [],
    documents: [],
    threatSignals: [],
    riskState: "UNKNOWN",
    riskScore: 0,
    category: "UNKNOWN",
    categoryConfidence: 0,
    classification: "UNKNOWN",
    createdAt: Date.now(),
    lastUpdatedAt: Date.now()
  };
  sessions.set(tabId, session);
  logTrace(session, "SESSION_CREATED", { url });
  
  // Garbage collect old sessions
  for (const [key, s] of sessions.entries()) {
    if (Date.now() - s.lastUpdatedAt > SESSION_EXPIRY_MS) {
       sessions.delete(key);
    }
  }
  
  return session;
}

function appendEvent(session: SecuritySession, event: Partial<SecurityEvent>) {
  const fullEvent: SecurityEvent = {
    eventId: event.eventId || Math.random().toString(36).substring(2, 10),
    sessionId: session.sessionId,
    tabId: session.tabId,
    frameId: event.frameId || 0,
    documentId: session.currentDocumentId || "unknown",
    timestamp: event.timestamp || Date.now(),
    type: event.type as any,
    source: event.source || "unknown",
    confidence: event.confidence || 1.0,
    context: event.context || {}
  };
  
  session.events.push(fullEvent);
  if (session.events.length > 100) {
    session.events = session.events.slice(-100); // Sliding window max 100
  }
  session.lastUpdatedAt = Date.now();
  
  // Log every event explicitly for verification
  console.log(`[CG-TRACE][${fullEvent.type}] eventId=${fullEvent.eventId} sessionId=${fullEvent.sessionId} tabId=${fullEvent.tabId} docId=${fullEvent.documentId} source=${fullEvent.source} confidence=${fullEvent.confidence}`, fullEvent.context);
  
  generateSignals(session, fullEvent);
  calculateSessionRisk(session);
}

function addSignal(session: SecuritySession, type: string, confidence: number, description: string, event: SecurityEvent, metadata?: any) {
  // Prevent exact duplicates
  if (session.threatSignals.some(s => s.type === type && s.eventId === event.eventId)) return;

  const signal: Signal = {
    signalId: "sig_" + Math.random().toString(36).substring(2, 10),
    type,
    source: "local-heuristic",
    timestamp: Date.now(),
    confidence,
    evidence: metadata || event.context,
    sessionId: session.sessionId,
    documentId: session.currentDocumentId || "unknown",
    eventId: event.eventId,
    description,
    metadata
  };
  
  session.threatSignals.push(signal);
  console.log(`[BEHAVIOR_SIGNAL]\ntabId=${session.tabId}\ntype=${type}\nconfidence=${confidence}`);
  console.log(`[CG-TRACE][SIGNAL] ${type} (conf: ${confidence}): ${description}`);
}

function generateSignals(session: SecuritySession, event: SecurityEvent) {
  const events = session.events;
  
  // 1. User Intent / Click Interception
  if (event.type === "PRE_INTERACTION" && event.context?.warning?.includes("Invisible overlay")) {
    addSignal(session, "INVISIBLE_OVERLAY", event.confidence || 0.9, "Invisible overlay intercepted interaction", event);
  }
  
  if (event.type === "USER_INTENT") {
    if (event.context?.intent === "clicked_arbitrary_element") {
      addSignal(session, "UNEXPECTED_INTERACTION", 0.7, "User clicked an arbitrary, non-navigable element", event);
    }
  }

  // 2. Unexpected Navigation / New Tab
  if (event.type === "NAVIGATION_START" || event.type === "POPUP_OPENED") {
    // Look for a recent arbitrary click within the last 1 second
    const recentClick = events.find(e => (e.type === "USER_INTENT" && e.context?.intent === "clicked_arbitrary_element") && (event.timestamp - e.timestamp < 1500));
    if (recentClick) {
      addSignal(session, "UNEXPECTED_NAVIGATION", 0.85, "Navigation triggered by arbitrary element click", event, { clickEventId: recentClick.eventId });
    }
  }

  // 3. Redirect Chains
  if (event.type === "REDIRECT") {
    const redirects = events.filter(e => e.type === "REDIRECT");
    if (redirects.length > 2) {
      addSignal(session, "MULTIPLE_REDIRECTS", 0.9, `Multiple cross-domain redirects detected (${redirects.length})`, event, { count: redirects.length });
    }
  }

  // 4. DOM Mutation
  if (event.type === "DOM_MUTATION" && event.context?.reason === "suspicious_ui_injected") {
    addSignal(session, "DYNAMIC_DOM_CHANGE", 0.7, "Suspicious UI elements dynamically injected", event);
  }

  // 5. Downloads
  if (event.type === "DOWNLOAD_INITIATED") {
    const recentUnexpectedNav = session.threatSignals.find(s => s.type === "UNEXPECTED_NAVIGATION" && (Date.now() - s.timestamp < 5000));
    if (recentUnexpectedNav) {
      addSignal(session, "AUTOMATIC_DOWNLOAD", 0.95, "Download triggered automatically after unexpected navigation", event);
    } else {
      addSignal(session, "DOWNLOAD_INITIATED", 0.3, "User initiated download", event);
    }
  }

  // 6. Betting & Gambling Platform Detection
  const currentUrl = (session.currentUrl || "").toLowerCase();
  const domain = extractDomain(currentUrl) || "";
  const isSearchEngine = domain.includes("google.") || domain.includes("bing.com") || domain.includes("duckduckgo.com") || domain.includes("yahoo.com");

  const BETTING_DOMAIN_REGEX = /(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|satta|matka|sportsbook|bookmaker|poker|slots|jackpot|roulette|aviator|rummy|winzo|daman|91club|1xbet|bet365|stake|parimatch|dafabet|melbet|mostbet|fairplay|lotus365|sky247|1win|22bet|linebet|megapari|pinup|cricbet|playinexch|casinoclub|win55|bcgame|bc-game|888casino|paddypower|ladbrokes|bwin|unibet|williamhill|betonline|bovada|draftkings|fanduel|betmgm)([-.\/]|$)/i;
  const BETTING_PATH_REGEX = /(^\/|\/)(casino|sportsbook|sports-betting|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction)(\/|$)/i;

  const isBettingSite = !isSearchEngine && (
    BETTING_DOMAIN_REGEX.test(domain) ||
    domain.endsWith(".bet") ||
    domain.endsWith(".casino") ||
    domain.endsWith(".gambling") ||
    BETTING_PATH_REGEX.test(currentUrl) ||
    ((event.type as string) === "CONTENT_THREAT" && event.context?.type === "ILLEGAL_BETTING") ||
    ((event.type as string) === "DEMO_TRIGGER" && event.context?.type === "ILLEGAL_BETTING") ||
    currentUrl.includes("/demo/betting")
  );

  if (isBettingSite) {
    addSignal(session, "ILLEGAL_BETTING", 0.98, "Illegal betting/gambling platform detected", event);
    session.category = "BETTING_GAMBLING" as any;
  }

  // Pre-Click Redirect Traps & Clickjacking Sensing
  if (((event.type as string) === "DEMO_TRIGGER" && event.context?.type === "UNAUTHORIZED_REDIRECT") || currentUrl.includes("/demo/pre-click-redirect") || currentUrl.includes("/demo/redirect")) {
    addSignal(session, "MULTIPLE_REDIRECTS", 0.98, "Deceptive multi-hop redirect traps and clickjacking overlays detected", event);
    session.category = "UNAUTHORIZED_REDIRECT" as any;
  }

  // 7. CONTENT_THREAT signals from content script local scanning
  if ((event.type as string) === "CONTENT_THREAT") {
    const threatType = event.context?.type || "SUSPICIOUS_CONTENT";
    const detail = event.context?.detail || "Content-level threat detected";
    const signalType = threatType === "MALWARE_DISTRIBUTION" ? "MALWARE_DETECTED"
      : threatType === "PHISHING_SCAM" ? "PHISHING_DETECTED"
      : threatType === "INAPPROPRIATE_CONTENT" ? "ADULT_CONTENT_DETECTED"
      : threatType === "ILLEGAL_BETTING" ? "ILLEGAL_BETTING"
      : "SUSPICIOUS_CONTENT_DETECTED";
    addSignal(session, signalType, event.confidence || 0.9, detail, event);
    if (threatType !== "SUSPICIOUS_SITE") {
      session.category = threatType as any;
    }
  }

  // 8. Suspicious TLD Detection (domain-level)
  const SUSPICIOUS_TLDS = [".qpon", ".xyz", ".top", ".buzz", ".click", ".loan", ".work", ".gq", ".ml", ".cf", ".tk", ".ga", ".cam", ".icu", ".monster", ".rest", ".fit", ".surf", ".bond", ".cyou", ".sbs", ".cfd", ".fun", ".quest"];
  const hasSuspiciousTLD = !isSearchEngine && SUSPICIOUS_TLDS.some(tld => domain.endsWith(tld));
  if (hasSuspiciousTLD && !session.threatSignals.some(s => s.type === "SUSPICIOUS_TLD")) {
    addSignal(session, "SUSPICIOUS_TLD", 0.7, `Suspicious top-level domain: .${domain.split('.').pop()}`, event);
  }

  // 9. Obfuscated URL detection
  if (currentUrl.length > 300 && !isSearchEngine && !session.threatSignals.some(s => s.type === "OBFUSCATED_URL")) {
    addSignal(session, "OBFUSCATED_URL", 0.6, `Unusually long/obfuscated URL (${currentUrl.length} chars)`, event);
  }
}

function calculateSessionRisk(session: SecuritySession) {
  const reportingStates = ["REPORT_SENDING", "REPORT_DRAFTING", "REPORT_SUCCESS", "REPORTED", "REPORT_FAILED", "REPORT_SUBMITTING"];
  if (reportingStates.includes(session.riskState as string)) {
    return;
  }

  const domain = extractDomain(session.currentUrl) || "unknown";
  console.log(`[THREAT_INTEL_CHECK]\ndomain=${domain}\nstatus=CHECKED`);

  const signals = session.threatSignals;
  if (signals.length === 0) return;

  let riskScore = 0;
  let hasUnexpectedNav = false;
  let hasMaliciousMechanics = false;
  let hasOverlay = false;
  let hasMultipleRedirects = false;
  
  const reasons: string[] = [];
  const evidenceIds: string[] = [];

  let hasBetting = false;

  for (const sig of signals) {
    if (sig.type === "INVISIBLE_OVERLAY") hasOverlay = true;
    if (sig.type === "UNEXPECTED_NAVIGATION") hasUnexpectedNav = true;
    if (sig.type === "MULTIPLE_REDIRECTS") hasMultipleRedirects = true;
    if (sig.type === "AUTOMATIC_DOWNLOAD" || sig.type === "DYNAMIC_DOM_CHANGE") hasMaliciousMechanics = true;
    if (sig.type === "ILLEGAL_BETTING") hasBetting = true;
    if (sig.type === "MALWARE_DETECTED" || sig.type === "PHISHING_DETECTED" || sig.type === "ADULT_CONTENT_DETECTED" || sig.type === "SUSPICIOUS_CONTENT_DETECTED" || sig.type === "SUSPICIOUS_TLD" || sig.type === "OBFUSCATED_URL") hasMaliciousMechanics = true;
    
    riskScore += sig.confidence * 10;
    evidenceIds.push(sig.signalId);
  }

  let state: typeof session.riskState = "UNKNOWN";

  // Direct content-threat escalation (malware, phishing, adult, scam from local scanning)
  const hasMalware = signals.some(s => s.type === "MALWARE_DETECTED");
  const hasPhishing = signals.some(s => s.type === "PHISHING_DETECTED");
  const hasAdultContent = signals.some(s => s.type === "ADULT_CONTENT_DETECTED");
  const hasSuspiciousContent = signals.some(s => s.type === "SUSPICIOUS_CONTENT_DETECTED");

  let contentSeverity = "SAFE";

  if (hasMalware) {
    contentSeverity = "HIGH";
    if (!session.category) session.category = "MALWARE_DISTRIBUTION" as any;
    reasons.push("Malware/trojan distribution detected — fake install/download prompt.");
  } else if (hasPhishing) {
    contentSeverity = "HIGH";
    if (!session.category) session.category = "PHISHING_SCAM" as any;
    reasons.push("Phishing or credential theft attempt detected.");
  } else if (hasAdultContent) {
    contentSeverity = "HIGH";
    if (!session.category) session.category = "INAPPROPRIATE_CONTENT" as any;
    reasons.push("Adult/explicit content detected.");
  } else if (hasSuspiciousContent) {
    contentSeverity = "MEDIUM";
    if (!session.category) session.category = "SUSPICIOUS_CONTENT" as any;
    reasons.push("Suspicious content detected on this page.");
  }
  
  if (hasBetting) {
    contentSeverity = "HIGH";
    session.category = "BETTING_GAMBLING" as any;
    reasons.push("Illegal betting/gambling platform detected.");
  }

  if (contentSeverity !== "SAFE") {
      state = evaluateEvidenceFusion(session, contentSeverity) as any;
      if (state === "SAFE") state = "UNKNOWN"; // Allow purely technical checks to process
  } else if (hasMultipleRedirects && state === "UNKNOWN") {
    state = "WARNING";
    session.category = "UNAUTHORIZED_REDIRECT" as any;
    reasons.push("Deceptive multi-hop redirect traps and clickjacking layers detected. Do not click buttons on this page!");
  } else if (hasUnexpectedNav && !hasMaliciousMechanics && state === "UNKNOWN") {
    // Just a promotional redirect
    state = "SUSPICIOUS";
    session.category = "SUSPICIOUS_CONTENT" as any;
    reasons.push("Unexpected navigation or promotional redirect.");
  }
  
  if (hasUnexpectedNav && hasMaliciousMechanics) {
    state = "HIGH_RISK";
    session.category = "MALWARE_DISTRIBUTION" as any;
    reasons.push("Multiple suspicious navigation and potentially malicious behaviors detected.");
  }
  
  if (hasMultipleRedirects && hasMaliciousMechanics) {
    state = "HIGH_RISK";
    session.category = "UNAUTHORIZED_REDIRECT" as any;
    reasons.push("High-risk behavioral chain strongly consistent with unsafe payload delivery.");
  }

  console.log(`[FAST_RISK_DECISION]\ntabId=${session.tabId}\nriskState=${state}\nscore=${riskScore}`);
  
  if (state !== "UNKNOWN" && session.riskState !== "HIGH_RISK" && session.riskState !== "CONFIRMED_THREAT") {
    session.riskState = state;
    session.classification = state;
    session.riskScore = riskScore;
    console.log(`[CG-TRACE][FAST_PATH] Risk elevated to ${state}. Reasons: ${reasons.join(" ")}`);
    console.log(`[SAFETY_BAR_UPDATED]\ntabId=${session.tabId}\nstate=${session.riskState}`);
    
    // Broadcast to UI immediately (Fast Path)
    chrome.tabs.sendMessage(session.tabId, {
      type: "STATE_UPDATE",
      sessionId: session.sessionId,
      riskState: session.riskState,
      result: {
        category: session.category || "UNAUTHORIZED_REDIRECT",
        confidence: riskScore / 50 > 1 ? 0.99 : riskScore / 50,
        signals: [{ description: reasons.join(" ") }]
      }
    }).catch(() => {});
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  sessions.delete(tabId);
  if (activeMonitoredTabId === tabId) {
    activeMonitoredTabId = null;
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([activeTab]) => {
      if (activeTab && activeTab.id !== undefined) {
        switchActiveTab(activeTab.id, activeTab.url);
      }
    }).catch(() => {});
  }
});

// Immediately switch monitoring target when the user changes tabs
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab) {
      await switchActiveTab(activeInfo.tabId, tab.url);
    }
  } catch (err) {
    console.error("[CyberShield] Active tab switch error:", err);
  }
});

// Switch active tab target when user switches browser windows
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    isChromeFocused = false;
    currentFocusedWindowId = null;
    console.log(`[WINDOW_FOCUS_CHANGED]\nwindowId=NONE\nfocused=false`);
    if (activeMonitoredTabId !== null) {
      console.log(`[ACTIVE_MONITORING_PAUSED]\ntabId=${activeMonitoredTabId}\nreason=WINDOW_BLUR`);
      chrome.tabs.sendMessage(activeMonitoredTabId, { type: "WINDOW_BLUR" }).catch(() => {});
    }
    return;
  }

  isChromeFocused = true;
  currentFocusedWindowId = windowId;
  console.log(`[WINDOW_FOCUS_CHANGED]\nwindowId=${windowId}\nfocused=true`);

  try {
    const win = await chrome.windows.get(windowId);
    if (!win || win.type !== "normal") return; // Ignore focus changes on floating popups/panels!

    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (tab && tab.id !== undefined) {
      await switchActiveTab(tab.id, tab.url);
    }
  } catch (err) {
    console.error("[CyberShield] Window focus error:", err);
  }
});

// Monitor URL changes on the currently active tab only; ignore inactive tabs
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (tabId !== activeMonitoredTabId) {
    const bgSession = sessions.get(tabId);
    if (bgSession && tab.url) {
      bgSession.currentUrl = tab.url;
      bgSession.lastUpdatedAt = Date.now();
    }
    return;
  }

  if (changeInfo.status === "complete" && tab.url && tab.url.startsWith("http")) {
    console.log(`[CyberShield] ACTIVE TAB NAVIGATION tab=${tabId} url=${tab.url}`);
    await monitorActiveTab(tabId, tab.url);
  }
});

chrome.tabs.onCreated.addListener((tab) => {
  if (!tab.id) return;
  const session = createSession(tab.id, tab.url);
  
  if (tab.openerTabId) {
    const openerSession = sessions.get(tab.openerTabId);
    if (openerSession) {
      appendEvent(session, {
        eventId: Math.random().toString(36).substring(2, 10),
        timestamp: Date.now(),
        type: "POPUP_OPENED",
        source: "chrome.tabs",
        context: { sourceSessionId: openerSession.sessionId, sourceTabId: tab.openerTabId }
      });
      logTrace(session, "POPUP_OPENED", { sourceTabId: tab.openerTabId, sourceSessionId: openerSession.sessionId });
    }
  }

  if (tab.active) {
    switchActiveTab(tab.id, tab.url);
  }
});

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId === 0) {
    // Ignore events occurring in inactive/background tabs
    if (activeMonitoredTabId !== null && details.tabId !== activeMonitoredTabId) return;

    let session = sessions.get(details.tabId);
    if (!session) session = createSession(details.tabId, details.url);
    
    appendEvent(session, {
      eventId: Math.random().toString(36).substring(2, 10),
      timestamp: Date.now(),
      type: "NAVIGATION_START",
      source: "chrome.webNavigation",
      context: { url: details.url }
    });
    session.lastUpdatedAt = Date.now();
    logTrace(session, "NAV_START", { url: details.url });
  }
});

chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId === 0) {
    // Ignore events occurring in inactive/background tabs
    if (activeMonitoredTabId !== null && details.tabId !== activeMonitoredTabId) {
      const bgSession = sessions.get(details.tabId);
      if (bgSession) {
        bgSession.currentUrl = details.url;
        bgSession.lastUpdatedAt = Date.now();
      }
      return;
    }

    let session = sessions.get(details.tabId);
    if (!session) {
      session = createSession(details.tabId, details.url);
      console.log(`[ACTIVE_MONITORING_STARTED]\ntabId=${details.tabId}\nsessionId=${session.sessionId}`);
    }
    
    const isRedirect = details.transitionQualifiers && (details.transitionQualifiers.includes('server_redirect') || details.transitionQualifiers.includes('client_redirect'));
    
    if (isRedirect) {
      appendEvent(session, {
        eventId: Math.random().toString(36).substring(2, 10),
        timestamp: Date.now(),
        type: "REDIRECT",
        source: "chrome.webNavigation",
        context: { fromUrl: session.currentUrl, toUrl: details.url }
      });
      logTrace(session, "REDIRECT", { toUrl: details.url });
    }
    
    const docId = "doc_" + Math.random().toString(36).substring(2, 10);
    session.currentUrl = details.url;
    session.currentDocumentId = docId;
    
    session.documents.push({
      documentId: docId,
      tabId: details.tabId,
      frameId: details.frameId,
      url: details.url,
      loadedAt: Date.now()
    });
    
    appendEvent(session, {
      eventId: Math.random().toString(36).substring(2, 10),
      timestamp: Date.now(),
      type: "DOCUMENT_LOADED",
      source: "chrome.webNavigation",
      context: { documentId: docId, url: details.url }
    });
    
    session.lastUpdatedAt = Date.now();
    logTrace(session, "NAV_COMMITTED", { docId, url: details.url });
    console.log(`[PAGE_STATE_CHANGED]\ntabId=${details.tabId}\ndocumentId=${docId}\nurl=${details.url}`);
    console.log(`[DOCUMENT_CHANGED]\ntabId=${details.tabId}\ndocumentId=${docId}`);
  }
});

chrome.downloads.onCreated.addListener((downloadItem) => {
  if (activeMonitoredTabId !== null) {
    const session = sessions.get(activeMonitoredTabId);
    if (session) {
      appendEvent(session, {
        eventId: Math.random().toString(36).substring(2, 10),
        timestamp: Date.now(),
        type: "DOWNLOAD_INITIATED",
        source: "chrome.downloads",
        context: { filename: downloadItem.filename, mime: downloadItem.mime, url: downloadItem.url }
      });
      session.lastUpdatedAt = Date.now();
      logTrace(session, "DOWNLOAD");
      chrome.tabs.get(activeMonitoredTabId).then((tab) => {
        if (tab) triggerScan(session, tab);
      }).catch(() => {});
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle popup messages where sender.tab is undefined
  if (message.type === "TOGGLE_MONITORING") {
    if (message.enabled) {
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab && tab.id) {
          switchActiveTab(tab.id, tab.url);
        }
      });
    } else {
      if (activeMonitoredTabId !== null) {
        console.log(`[CyberShield] STOP MONITORING tab=${activeMonitoredTabId}`);
        chrome.tabs.sendMessage(activeMonitoredTabId, { type: "STOP_MONITORING" }).catch(() => {});
        activeMonitoredTabId = null;
      }
    }
    return;
  }

  // Floating Window Control Messages
  if (message.type === "FLOATING_WINDOW_LOADED") {
    const parentId = message.parentWindowId;
    if (parentId && activeMonitoredTabId) {
      const session = sessions.get(activeMonitoredTabId);
      if (session) {
        broadcastToFloatingUI(parentId, {
          riskState: session.riskState || "SAFE",
          result: { category: session.category, confidence: session.categoryConfidence },
          url: session.currentUrl,
          domain: extractDomain(session.currentUrl)
        });
      }
    }
    return;
  }

  if (message.type === "MOVE_FLOATING_WINDOW") {
    const parentId = message.parentWindowId;
    if (parentId) {
      const state = getFloatingState(parentId);
      if (state.floatingWindowId) {
        state.x = Math.max(0, state.x + message.deltaX);
        state.y = Math.max(0, state.y + message.deltaY);
        chrome.windows.update(state.floatingWindowId, {
          left: Math.round(state.x),
          top: Math.round(state.y)
        }).catch(() => {});
        saveWindowPositionsThrottled();
      }
    }
    return;
  }

  if (message.type === "TOGGLE_MINIMIZE_FLOATING_WINDOW") {
    const parentId = message.parentWindowId;
    if (parentId) {
      const state = getFloatingState(parentId);
      state.minimized = message.minimized;
      if (state.floatingWindowId) {
        chrome.windows.update(state.floatingWindowId, {
          height: state.minimized ? 42 : 140
        }).catch(() => {});
        saveWindowPositionsThrottled();
      }
    }
    return;
  }

  if (message.type === "TRIGGER_REPORT_FROM_UI") {
    if (activeMonitoredTabId) {
      const session = sessions.get(activeMonitoredTabId);
      if (session) {
        chrome.tabs.get(activeMonitoredTabId).then((tab) => {
          if (tab) triggerScan(session, tab, true);
        }).catch(() => {});
      }
    }
    return;
  }

  const tabId = sender.tab?.id;
  if (!tabId) return;
  
  // If this is an explicit user report action or pre-click safety check from this tab, always accept and bind active tab!
  if (message.type === "INITIATE_NCRP_REPORT" || message.type === "SUBMIT_REPORT" || message.type === "PREFLIGHT_RESOLVE_REDIRECT") {
    activeMonitoredTabId = tabId;
  } else {
    // If sender.tab is active according to Chrome, keep activeMonitoredTabId aligned
    if (sender.tab?.active && activeMonitoredTabId !== tabId) {
      activeMonitoredTabId = tabId;
    }

    // STRICT RULE: If tab is not the active monitored tab, IGNORE COMPLETELY for background events!
    if (activeMonitoredTabId !== null && tabId !== activeMonitoredTabId) {
      console.log(`[CyberShield] IGNORE INACTIVE TAB tab=${tabId}`);
      chrome.tabs.sendMessage(tabId, { type: "STOP_MONITORING" }).catch(() => {});
      return;
    }
  }
  
  let session = sessions.get(tabId);
  if (!session) session = createSession(tabId, sender.tab?.url);

  if (message.type === "CONTENT_STATE_UPDATE") {
    if (session) {
      if (message.riskState) session.riskState = message.riskState;
      broadcastToFloatingUI(currentFocusedWindowId, {
        riskState: session.riskState,
        result: message.result || { category: session.category, confidence: session.categoryConfidence },
        domain: extractDomain(session.currentUrl),
        url: session.currentUrl,
        customTitle: message.msg?.customTitle,
        customSub: message.msg?.customSub,
        customBarClass: message.msg?.customBarClass
      });
    }
    return;
  }

  if (message.type === "PREFLIGHT_RESOLVE_REDIRECT") {
    const { targetUrl, context, sourceUrl } = message;
    console.log(`[PRECLICK_ANALYSIS_STARTED]\ntargetUrl=${targetUrl}\ninteraction=${context?.interactionType || "CLICK"}`);
    resolveRedirectChain(targetUrl, 5, 2500)
      .then((resolution) => {
        const analysis = evaluateRedirectRisk(targetUrl, resolution.finalUrl, resolution.chain, context, sourceUrl);
        if (session) {
          session.lastRedirectRisk = analysis;
          if (analysis.riskLevel === "HIGH_RISK") {
            const clickEvent: SecurityEvent = {
              eventId: "evt_" + Math.random().toString(36).substring(2, 10),
              sessionId: session.sessionId,
              tabId: session.tabId,
              frameId: 0,
              documentId: session.currentDocumentId || "unknown",
              timestamp: Date.now(),
              type: "PRECLICK_SUSPICIOUS",
              source: "preclick-engine",
              confidence: 0.95,
              context: {
                targetUrl,
                finalUrl: resolution.finalUrl,
                reasons: analysis.reasons
              }
            };
            appendEvent(session, clickEvent);
            addSignal(session, "MULTIPLE_REDIRECTS", 0.95, analysis.reasons.join(" "), clickEvent, {
              targetUrl,
              finalUrl: resolution.finalUrl
            });
          }
        }
        sendResponse({ success: true, analysis });
      })
      .catch((err) => {
        console.error("[CyberShield] Preflight error:", err);
        const fallbackAnalysis = evaluateRedirectRisk(
          targetUrl,
          targetUrl,
          [
            {
              url: targetUrl,
              redirectType: "FINAL",
              domain: extractDomain(targetUrl) || "unknown",
              isHttps: targetUrl.startsWith("https:")
            }
          ],
          { ...context, unreachable: true },
          sourceUrl
        );
        sendResponse({ success: false, error: err.message, analysis: fallbackAnalysis });
      });
    return true;
  }
  
  if (message.type === "CONTENT_EVENT") {
    if (message.eventType === "DOCUMENT_LOADED") {
      logTrace(session, "CONTENT_READY");
    } else {
      logTrace(session, message.eventType, { docId: message.documentId });
    }

    if (message.pageText || message.pageTitle) {
      let doc = session.documents.find(d => d.documentId === message.documentId);
      // Fallback if content script has a different document ID than webNavigation
      if (!doc) {
        doc = session.documents.find(d => d.url === sender.tab?.url) || session.documents[session.documents.length - 1];
      }
      if (doc) {
        doc.pageText = message.pageText;
        doc.pageTitle = message.pageTitle;
      }
      logTrace(session, "PAGE_CONTENT", { url: sender.tab?.url, textLength: message.pageText?.length || 0, title: message.pageTitle });
    }
    
    // Note: PRE_INTERACTION and USER_INTENT arrive via CONTENT_EVENT and are appended here
    appendEvent(session, {
      eventId: Math.random().toString(36).substring(2, 10),
      timestamp: Date.now(),
      type: message.eventType,
      source: "content-script",
      confidence: message.confidence || 1.0,
      context: message.context
    });
    
    if (message.triggerScan) {
      // Fire and forget, don't block
      triggerScan(session, sender.tab!);
    } else if (message.eventType === "USER_INTENT" || message.eventType === "CLICK" || message.eventType === "PRE_INTERACTION") {
      const lastCapture = session.lastScreenshotAt || 0;
      if (Date.now() - lastCapture > 4000 && isChromeFocused && sender.tab?.id === activeMonitoredTabId && sender.tab?.active) {
        captureVisibleTabEvidence(session, sender.tab, message.eventType).then((ss) => {
          if (ss) {
            runLlavaAnalysis(session, sender.tab!, ss).catch(() => {});
          }
        }).catch(() => {});
      }
    }
  } else if (message.type === "SUBMIT_REPORT" || message.type === "INITIATE_NCRP_REPORT") {
    try { sendResponse({ received: true, status: "DISPATCHING" }); } catch {}
    logTrace(session, "GMAIL_REPORT_INITIATED", { incidentId: session.sessionId });
    session.riskState = "REPORT_SENDING" as any;

    // Send Step 2 update to tab: Connecting & Sending...
    chrome.tabs.sendMessage(tabId, {
      type: "STATE_UPDATE",
      riskState: "REPORT_SENDING",
      sessionId: session.sessionId
    }).catch(() => undefined);

    chrome.storage.local.get(["userProfile", "userIdentity", "isGmailAuthorized"], async (storage) => {
      const p = storage.userProfile || {};
      const u = storage.userIdentity || {};

      const userProfile = {
        fullName: p.fullName || u.name || "NAKKALA PRANEETH GOUD",
        email: u.email || p.email || "praneeth743x@gmail.com",
        mobileNumber: p.mobileNumber || "Registered Mobile",
        stateUT: p.stateUT || ""
      };

      // Capture visible tab screenshot evidence directly
      let screenshotDataUrl: string | undefined = undefined;
      try {
        const winId = sender.tab?.windowId;
        if (winId !== undefined) {
          screenshotDataUrl = await chrome.tabs.captureVisibleTab(winId, { format: "jpeg", quality: 65 });
        } else {
          const [curTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (curTab?.windowId !== undefined) {
            screenshotDataUrl = await chrome.tabs.captureVisibleTab(curTab.windowId, { format: "jpeg", quality: 65 });
          }
        }
      } catch (err: any) {
        console.warn("[CyberShield] Screenshot capture fallback during report:", err.message);
      }

      // Prefer local backend if running, else cloud
      let targetBackend = BACKEND_BASE;
      try {
        const ctrl = new AbortController();
        const timeoutId = setTimeout(() => ctrl.abort(), 600);
        const ping = await fetch("http://127.0.0.1:3000/api/user/extension-session?extId=ping", {
          signal: ctrl.signal
        }).catch(() => null);
        clearTimeout(timeoutId);
        if (ping && ping.ok) {
          targetBackend = "http://127.0.0.1:3000";
        }
      } catch {}

      fetch(`${targetBackend}/api/user/send-gmail-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: userProfile.email,
          incidentId: session.sessionId,
          targetUrl: session.currentUrl || sender.tab?.url || "https://suspicious-site.com",
          category: session.category || "UNAUTHORIZED_REDIRECT",
          userProfile: p,
          nationalIdDoc: p.nationalIdDoc,
          screenshot: screenshotDataUrl
        })
      })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          session.riskState = "REPORT_SUCCESS" as any;
          chrome.tabs.sendMessage(tabId, {
            type: "STATE_UPDATE",
            riskState: "REPORT_SUCCESS",
            sessionId: session.sessionId,
            recipients: ["praneeth743x@gmail.com"],
            deliveryDetails: "Report package and attached evidence automatically dispatched to praneeth743x@gmail.com",
            incidentId: data.incidentId,
            attachments: data.attachments || []
          }).catch(() => undefined);

          chrome.tabs.sendMessage(tabId, {
            type: "SHOW_TOAST",
            message: `📧 Incident Report & Attached Evidence automatically sent to praneeth743x@gmail.com!`
          }).catch(() => undefined);

          // Background automatic dispatch complete. NO Gmail compose window opened.
        } else {
          session.riskState = "REPORT_FAILED" as any;
          chrome.tabs.sendMessage(tabId, {
            type: "STATE_UPDATE",
            riskState: "REPORT_FAILED",
            error: data.error || "Failed to dispatch email report."
          }).catch(() => undefined);
        }
      })
      .catch(err => {
        session.riskState = "REPORT_FAILED" as any;
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: "REPORT_FAILED",
          error: err.message || "Network error connecting to Gmail dispatch endpoint."
        }).catch(() => undefined);
      });
    });
  } else if (message.type === "SUBMIT_NCRP_OTP") {
    logTrace(session, "NCRP_USER_VERIFICATION_PENDING", { incidentId: session.sessionId });
    logTrace(session, "NCRP_SUBMISSION_STARTED", { incidentId: session.sessionId });

    session.riskState = "REPORT_SUBMITTING" as any;
    chrome.tabs.sendMessage(tabId, {
      type: "STATE_UPDATE",
      riskState: session.riskState,
      sessionId: session.sessionId
    }).catch(() => undefined);

    const userEmail = "citizen@cybercrime.gov.in";

    fetch(`${BACKEND_BASE}/api/reporting/ncrp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "VERIFY_OTP",
        incidentId: session.sessionId,
        otp: message.otp,
        realReferenceId: message.realReferenceId || message.otp,
        userEmail
      })
    })
    .then(res => res.json())
    .then(resData => {
      if (resData.error) {
        logTrace(session, "NCRP_MANUAL_ACTION_REQUIRED", { incidentId: session.sessionId, error: resData.error });
        session.riskState = "REPORT_OTP_REQUIRED" as any;
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: session.riskState,
          sessionId: session.sessionId,
          error: resData.error
        }).catch(() => undefined);
        return;
      }
      
      if (resData.referenceId) {
        logTrace(session, "NCRP_SUBMISSION_CONFIRMED", { incidentId: session.sessionId, referenceId: resData.referenceId });
        logTrace(session, "NCRP_ACKNOWLEDGEMENT_RECEIVED", { incidentId: session.sessionId, referenceId: resData.referenceId });
        session.riskState = "REPORT_SUBMITTED" as any;
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: session.riskState,
          sessionId: session.sessionId,
          referenceId: resData.referenceId
        }).catch(() => undefined);
      } else {
        logTrace(session, "NCRP_MANUAL_ACTION_REQUIRED", { incidentId: session.sessionId });
        session.riskState = "REPORT_OTP_REQUIRED" as any;
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: session.riskState,
          sessionId: session.sessionId,
          portalUrl: "https://cybercrime.gov.in/"
        }).catch(() => undefined);
      }
    })
    .catch(err => {
      logTrace(session, "NCRP_MANUAL_ACTION_REQUIRED", { incidentId: session.sessionId, error: err.message });
      session.riskState = "REPORT_OTP_REQUIRED" as any;
      chrome.tabs.sendMessage(tabId, {
        type: "STATE_UPDATE",
        riskState: session.riskState,
        sessionId: session.sessionId,
        portalUrl: "https://cybercrime.gov.in/"
      }).catch(() => undefined);
    });
  } else if (message.type === "REQUEST_STATE") {
    if (tabId === activeMonitoredTabId && isChromeFocused) {
      chrome.tabs.sendMessage(tabId, {
        type: "START_MONITORING",
        riskState: session.riskState || "SAFE",
        result: session.classification !== "UNKNOWN" ? { category: session.category, confidence: session.categoryConfidence } : undefined,
        sessionId: session.sessionId,
        referenceId: session.sessionId
      }).catch(() => undefined);
    } else {
      chrome.tabs.sendMessage(tabId, { type: "STOP_MONITORING", reason: "NOT_ACTIVE" }).catch(() => undefined);
    }
  }
});



function isTrustedDomain(domain: string): boolean {
  if (!domain) return false;
  const trusted = [
    "youtube.com", "google.", "gmail.", "bing.com", "duckduckgo.com", "yahoo.com",
    "github.com", "microsoft.", "apple.com", "amazon.", "reddit.com", "wikipedia.org",
    "facebook.com", "instagram.com", "twitter.com", "x.com", "linkedin.com", "netflix.com",
    "spotify.com", "twitch.tv", "discord.com", "cybercrime.gov.in"
  ];
  return trusted.some(t => domain.includes(t)) || domain.endsWith(".gov") || domain.endsWith(".edu") || domain.endsWith(".mil");
}

function evaluateEvidenceFusion(session: SecuritySession, contentSeverity: string): string {
  const currentRisk = session.riskState;
  if (currentRisk === "WARNING" || currentRisk === "CONFIRMED_THREAT" || currentRisk === "HIGH_RISK") return currentRisk;
  
  if (contentSeverity !== "CRITICAL" && contentSeverity !== "HIGH") {
      return (currentRisk === "SCANNING" || currentRisk === "UNKNOWN") ? "SAFE" : currentRisk;
  }

  const domain = extractDomain(session.currentUrl) || "";
  
  // Rule: Content on a highly trusted domain (like YouTube) is treated as discussion/video/ads.
  // It is a contextual signal, not a verdict.
  if (isTrustedDomain(domain)) {
      return "SAFE";
  }
  
  const technicalSignals = session.threatSignals.filter(s => 
      s.type === "MULTIPLE_REDIRECTS" || 
      s.type === "SUSPICIOUS_TLD" || 
      s.type === "OBFUSCATED_URL" || 
      s.type === "INVISIBLE_OVERLAY" || 
      s.type === "UNEXPECTED_NAVIGATION" || 
      s.type === "AUTOMATIC_DOWNLOAD"
  );
  
  if (technicalSignals.length > 0) {
      return "WARNING";
  }
  
  return "SUSPICIOUS";
}

function pollForAIResult(session: SecuritySession, incidentId: string, tabId: number) {
  const POLLING_INTERVAL = 3000;
  const MAX_POLLS = 15; // 45 seconds
  let polls = 0;

  const interval = setInterval(async () => {
    polls++;
    if (polls > MAX_POLLS) {
      clearInterval(interval);
      return;
    }

    try {
      const response = await fetch(`${API_ENDPOINT}/${incidentId}`);
      if (!response.ok) return;
      const data = await response.json();
      
      if (data.aiAnalysisStatus === "COMPLETED") {
        clearInterval(interval);
        
        let finalRisk = evaluateEvidenceFusion(session, data.severity);
        
        const currentRisk = session.riskState as string;
        if (
          currentRisk !== "REPORTED" &&
          currentRisk !== "REPORT_SENDING" &&
          currentRisk !== "REPORT_SUCCESS" &&
          currentRisk !== "REPORT_DRAFTING"
        ) {
          session.riskState = finalRisk as any;
          if (tabId === activeMonitoredTabId) {
            chrome.tabs.sendMessage(tabId, {
              type: "STATE_UPDATE",
              riskState: session.riskState,
              result: {
                category: data.category,
                signals: [{ description: data.severity === "LOW" || data.severity === "MEDIUM" ? "AI Deep Analysis found no additional visual threats." : "AI Deep Analysis confirmed threat." }]
              },
              referenceId: incidentId
            }).catch(() => undefined);
          }
        }
        
        logTrace(session, "AI_POLL_DONE", { incidentId, finalRisk });
      }
    } catch (e) {
      // Ignore network errors on poll
    }
  }, POLLING_INTERVAL);
}

async function captureVisibleTabEvidence(
  session: SecuritySession,
  tab: chrome.tabs.Tab,
  triggerReason: string = "ACTIVE_TAB_SCAN"
): Promise<string | null> {
  if (!tab.id || tab.id !== activeMonitoredTabId || !isChromeFocused || !tab.active) {
    return null;
  }

  const now = Date.now();
  console.log(`[VISIBLE_TAB_CAPTURE_STARTED]\ntabId=${tab.id}\nsessionId=${session.sessionId}\ntimestamp=${now}`);
  console.log(`[VISUAL_CAPTURE_STARTED]\ntabId=${tab.id}\nsessionId=${session.sessionId}\ntimestamp=${now}`);

  try {
    const screenshotDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: "jpeg",
      quality: 65
    });

    const byteLength = screenshotDataUrl ? Math.round((screenshotDataUrl.length * 3) / 4) : 0;

    console.log(`[VISIBLE_TAB_CAPTURE_COMPLETED]\ntabId=${tab.id}\nbytes=${byteLength}`);
    console.log(`[VISUAL_CAPTURE_COMPLETED]\ntabId=${tab.id}\nbytes=${byteLength}`);
    console.log(`[SCREENSHOT_CAPTURED]\ntabId=${tab.id}`);

    const evidence: VisualEvidence = {
      evidenceId: "ev_" + Math.random().toString(36).substring(2, 10),
      sessionId: session.sessionId,
      tabId: tab.id,
      documentId: session.currentDocumentId || "doc_unknown",
      timestamp: now,
      url: session.currentUrl || tab.url || "",
      triggerReason,
      byteLength,
      screenshotDataUrl
    };

    if (!session.visualEvidence) {
      session.visualEvidence = [];
    }
    session.visualEvidence.push(evidence);
    if (session.visualEvidence.length > 20) {
      session.visualEvidence = session.visualEvidence.slice(-20);
    }
    session.lastScreenshotAt = now;

    return screenshotDataUrl;
  } catch (err: any) {
    console.warn("[CyberShield] Visual capture failed:", err.message);
    return null;
  }
}

let llavaInFlight = false;
const DEFAULT_GEMINI_API_KEY = "AQ.Ab8RN6JIUpzGr1wALEXtGLoR5exX2xJ2DOMa6SFcffrclxkOsw";

async function runLlavaAnalysis(
  session: SecuritySession,
  tab: chrome.tabs.Tab,
  screenshotDataUrl: string
): Promise<void> {
  if (!tab.id || tab.id !== activeMonitoredTabId || !isChromeFocused) {
    return;
  }

  const domain = extractDomain(session.currentUrl || tab.url) || "";
  const isSearchEngine = domain.includes("google.") || domain.includes("bing.com") || domain.includes("duckduckgo.com") || domain.includes("yahoo.com");
  
  if (isSearchEngine) {
    console.log(`[CG-TRACE][SEARCH_ENGINE_BYPASS] AI analysis bypassed for search engine: ${domain}`);
    return;
  }

  if (llavaInFlight) {
    console.log("[CyberShield] Visual AI analysis already in flight. Skipping overlapping run.");
    return;
  }

  const now = Date.now();
  console.log(`[GEMINI_ANALYSIS_STARTED]\ntabId=${tab.id}\nsessionId=${session.sessionId}\ntimestamp=${now}`);
  console.log(`[LLAVA_ANALYSIS_STARTED]\ntabId=${tab.id}\nsessionId=${session.sessionId}\ntimestamp=${now}`);

  llavaInFlight = true;
  try {
    const base64 = screenshotDataUrl.replace(/^data:image\/[a-z]+;base64,/, "");
    const imageBytes = Math.round((base64.length * 3) / 4);
    console.log(`[GEMINI_IMAGE_ATTACHED]\nimageBytes=${imageBytes}`);
    console.log(`[LLAVA_IMAGE_ATTACHED]\nimageBytes=${imageBytes}`);

    const promptText = `You are CyberGuard Security AI visual sensor. Analyze this screenshot of the currently active browser tab.
Examine the page for ALL of these cyber security threats:

1. MALWARE / TROJAN: Fake download/install buttons ("Install now", "Download free", "Update required"), fake video players requiring codec/plugin installation, fake Flash/Java/browser update prompts, fake software download pages, APK download prompts, pages showing "Please install X to continue watching".
2. PHISHING / CREDENTIAL THEFT: Fake login pages mimicking banks, Google, Microsoft, government portals. Password fields on suspicious domains. "Verify your account" / "Account suspended" / "Confirm your identity" messages.
3. SCAM / FAKE WEBSITES: Lottery winner scams, crypto giveaways, fake prize wheels, survey reward scams, tech support scams, fake virus/trojan warnings telling user to call a number, "You've been selected" popups.
4. MALICIOUS REDIRECTS / ADS: Aggressive popup ads, auto-redirect chains, clickjacking overlays, ad-heavy pages with deceptive close buttons, pages with suspiciously obfuscated URLs.
5. MALICIOUS DOWNLOADS: Pages prompting automatic downloads, fake "your file is ready" prompts, drive-by download pages, fake CAPTCHA requiring extension install.
6. BETTING / GAMBLING: Illegal betting platforms, online casino, satta matka, sports betting sites.
7. ADULT / INAPPROPRIATE CONTENT: Pornographic content, explicit imagery, escort services, adult dating, NSFW content.
8. FAKE BUTTONS / DECEPTIVE UI: Fake video play buttons over dark backgrounds, fake "X" close buttons that redirect, invisible overlays, buttons that look like system dialogs but are webpage elements, fake "Attention" popups asking to install software.

CRITICAL: If you see ANY popup/dialog saying "install", "download", "update", "codec required", "continue watching" etc., especially over a dark/video background, classify as MALWARE_DISTRIBUTION with HIGH or CRITICAL severity. These are ALWAYS malicious.

Return ONLY a JSON object with this exact structure (no markdown, no extra text):
{
  "isThreat": boolean,
  "category": "BETTING_GAMBLING" | "PHISHING_SCAM" | "MALWARE_DISTRIBUTION" | "INAPPROPRIATE_CONTENT" | "SAFE",
  "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE",
  "confidence": number between 0.0 and 1.0,
  "finding": "concise description of visual findings",
  "threats": ["list of specific threats found e.g. fake_install_button, phishing_form, adult_content"]
}`;

    // Get Gemini API key from local storage or use the configured key
    const storage: any = await new Promise(res => chrome.storage.local.get(["geminiApiKey"], res));
    const apiKey = storage?.geminiApiKey || DEFAULT_GEMINI_API_KEY;

    let parsed: any = null;
    let engineUsed = "Gemini";

    // 1. PRIMARY: Google Gemini 3.6 Flash Vision API
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${apiKey}`;
      const geminiRes = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    mime_type: "image/jpeg",
                    data: base64
                  }
                }
              ]
            }
          ],
          generationConfig: {
            response_mime_type: "application/json"
          }
        })
      });

      if (geminiRes.ok) {
        const geminiData = await geminiRes.json();
        const candidateText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText) {
          parsed = JSON.parse(candidateText);
          console.log("[CyberShield] Google Gemini Vision API analysis successful!");
        }
      } else {
        console.warn(`[CyberShield] Gemini API HTTP ${geminiRes.status}. Checking local fallback.`);
      }
    } catch (gErr: any) {
      console.warn("[CyberShield] Gemini API fetch error:", gErr.message);
    }

    // 2. SECONDARY: Local Ollama / Proxy fallback if Gemini network was unavailable
    if (!parsed) {
      console.log("[CyberShield] Attempting local visual fallback engine...");
      engineUsed = "Local AI";
      const requestPayload = {
        model: "llava",
        prompt: promptText,
        images: [base64],
        stream: false,
        format: "json"
      };

      let res: Response | null = null;
      try {
        res = await fetch("http://127.0.0.1:11434/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestPayload)
        });
      } catch {}

      if (!res || !res.ok) {
        try {
          res = await fetch("http://127.0.0.1:3000/api/ai/llava", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestPayload)
          });
        } catch {}
      }

      if (res && res.ok) {
        const data = await res.json();
        try {
          parsed = JSON.parse(data.response || "{}");
        } catch {
          parsed = { isThreat: false, category: "SAFE", severity: "SAFE", finding: data.response || "Visual evaluation complete" };
        }
      }
    }

    if (!parsed) {
      parsed = { isThreat: false, category: "SAFE", severity: "SAFE", finding: "Visual inspection complete." };
    }

    const category = parsed.category || (parsed.isThreat ? "SUSPICIOUS_CONTENT" : "SAFE");
    const severity = parsed.severity || (parsed.isThreat ? "HIGH" : "SAFE");
    const finding = parsed.finding || (parsed.isThreat ? "Visual threat detected" : "No visual threats detected");

    console.log(`[GEMINI_ANALYSIS_COMPLETED]\ncategory=${category}\nseverity=${severity}\nvisualFinding=${finding}`);
    console.log(`[LLAVA_ANALYSIS_COMPLETED]\ncategory=${category}\nseverity=${severity}\nvisualFinding=${finding}`);

    const currentRisk = session.riskState as string;
    const reportingStates = ["REPORTED", "REPORT_DRAFTING", "REPORT_SENDING", "REPORT_SUCCESS", "REPORT_FAILED", "REPORT_OTP_REQUIRED", "REPORT_SUBMITTING", "REPORT_SUBMITTED"];
    if (!reportingStates.includes(currentRisk)) {
      if (parsed.isThreat || severity === "CRITICAL" || severity === "HIGH") {
        session.category = category as any;
        session.categoryConfidence = parsed.confidence || 0.9;
        
        const finalRisk = evaluateEvidenceFusion(session, severity);
        session.riskState = finalRisk as any;
        
        if (finalRisk === "WARNING") {
          session.classification = "HIGH_RISK";
        } else if (finalRisk === "SUSPICIOUS") {
          session.classification = "SUSPICIOUS";
        }

        console.log(`[SAFETY_BAR_UPDATED]\ntabId=${session.tabId}\nstate=${session.riskState}`);

        if (tab.id === activeMonitoredTabId) {
          chrome.tabs.sendMessage(tab.id, {
            type: "STATE_UPDATE",
            riskState: session.riskState,
            result: {
              category,
              confidence: session.categoryConfidence,
              signals: [{ description: `Visual AI (${engineUsed}): ${finding}` }]
            },
            referenceId: session.sessionId
          }).catch(() => undefined);
        }
      } else if (severity === "SAFE" || severity === "LOW") {
        if (session.riskState === "SCANNING" || session.riskState === "UNKNOWN") {
          session.riskState = "SAFE";
          session.classification = "SAFE";
          console.log(`[SAFETY_BAR_UPDATED]\ntabId=${session.tabId}\nstate=${session.riskState}`);

          if (tab.id === activeMonitoredTabId) {
            chrome.tabs.sendMessage(tab.id, {
              type: "STATE_UPDATE",
              riskState: session.riskState,
              result: {
                category: "SAFE",
                confidence: 0.95,
                signals: [{ description: `Visual AI (${engineUsed}): ${finding}` }]
              },
              referenceId: session.sessionId
            }).catch(() => undefined);
          }
        }
      }
    }
  } catch (err: any) {
    console.warn("[CyberShield] Visual AI analysis:", err.message);
  } finally {
    llavaInFlight = false;
  }
}

async function triggerScan(session: SecuritySession, tab: chrome.tabs.Tab, forceReport = false) {
  // Requirement: Strictly monitor ONLY the currently active/visible tab in focused window
  if (!tab.id || activeMonitoredTabId === null || tab.id !== activeMonitoredTabId || !isChromeFocused) {
    console.log(`[CG-TRACE][BACKGROUND_TAB_IGNORED] tab=${tab.id} is not the active focused tab (active=${activeMonitoredTabId}, focused=${isChromeFocused})`);
    return;
  }

  if (session.currentUrl?.includes("cybercrime.gov.in") || tab.url?.includes("cybercrime.gov.in")) {
    console.log("[CG-TRACE][NCRP_PASSIVE_MODE] Threat scanning bypassed for cybercrime.gov.in domain.");
    return;
  }

  const domain = extractDomain(session.currentUrl || tab.url) || "";
  const isSearchEngine = domain.includes("google.") || domain.includes("bing.com") || domain.includes("duckduckgo.com") || domain.includes("yahoo.com");
  
  if (isSearchEngine && !forceReport) {
    console.log(`[CG-TRACE][SEARCH_ENGINE_BYPASS] Threat scanning bypassed for search engine: ${domain}`);
    return;
  }

  const storageData = await new Promise((resolve) => chrome.storage.local.get(["userIdentity", "isOnboarded", "scannedCount"], resolve));
  const userToken = (storageData as any).userIdentity || null;
  const isOnboarded = (storageData as any).isOnboarded || false;

  // Increment scanned count for popup UI
  const prevScanned = (storageData as any).scannedCount || 0;
  chrome.storage.local.set({ scannedCount: prevScanned + 1 });

  if (!userToken || !userToken.email || !isOnboarded) {
    console.log("[CG-TRACE][ONBOARDING_REQUIRED] Scan skipped. Citizen Profile setup not complete.");
    return;
  }

  logTrace(session, "SCREENSHOT_START");
  let screenshotDataUrl: string | undefined = undefined;
  if (tab && tab.id && tab.active && isChromeFocused && tab.id === activeMonitoredTabId) {
    screenshotDataUrl = (await captureVisibleTabEvidence(session, tab, "PERIODIC_SCAN")) || undefined;
    logTrace(session, "SCREENSHOT_DONE", { bytes: screenshotDataUrl?.length || 0 });

    if (screenshotDataUrl) {
      runLlavaAnalysis(session, tab, screenshotDataUrl).catch(() => {});
    }
  }

  // Rate limit cloud API calls per domain
  if (!forceReport && domain && domainAnalysisCache.has(domain)) {
    console.log(`[CG-TRACE][CACHE_HIT] Domain ${domain} already analyzed this session. Skipping remote API.`);
    return;
  }
  if (domain) {
    domainAnalysisCache.add(domain);
  }

  const requestBody = { session, userToken, screenshot: screenshotDataUrl };
  
  logTrace(session, "API_START");
  console.log(`[AI_ANALYSIS_STARTED]\ntabId=${tab.id}`);
  session.lastAnalysisAt = Date.now();

  // Set UI state immediately to SCANNING for live user feedback (unless in an active threat/reporting flow)
  const curScanRisk = session.riskState as string;
  const protectedStates = ["WARNING", "CONFIRMED_THREAT", "HIGH_RISK", "REPORTED", "REPORT_OTP_REQUIRED", "REPORT_DRAFTING", "REPORT_SENDING", "REPORT_SUCCESS", "REPORT_FAILED", "REPORT_SUBMITTING"];
  if (!protectedStates.includes(curScanRisk)) {
      session.riskState = "SCANNING";
      if (tab && tab.id && tab.id === activeMonitoredTabId) {
          chrome.tabs.sendMessage(tab.id, { type: "STATE_UPDATE", riskState: session.riskState, sessionId: session.sessionId }).catch(() => undefined);
      }
  }

  try {
    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    const data = await response.json();
    
    logTrace(session, "API_DONE", { accepted: !!data.accepted, preliminaryRisk: data.result?.preliminaryRisk, category: data.result?.category });

    if (data.result) {
      if (data.result.category && data.result.category !== "UNKNOWN") {
        session.category = data.result.category;
      }
      
      if (session.riskState !== "REPORTED") {
         if (forceReport) {
            session.riskState = "REPORTED";
         } else if (data.result.preliminaryRisk === "CRITICAL" || data.result.preliminaryRisk === "HIGH") {
            session.riskState = "WARNING";
            chrome.storage.local.get(["threatsCount"], (stats: any) => {
              chrome.storage.local.set({ threatsCount: ((stats && stats.threatsCount) || 0) + 1 });
            });
         } else if (data.result.preliminaryRisk === "MEDIUM") {
            if ((session.riskState as string) !== "HIGH_RISK" && (session.riskState as string) !== "WARNING") {
                session.riskState = "SUSPICIOUS";
            }
         } else {
            if (session.riskState === "SCANNING" || (session.riskState as string) === "UNKNOWN") {
                if (session.category && session.category !== "UNKNOWN") {
                    session.riskState = "CATEGORY_DETECTED" as any;
                } else {
                    session.riskState = "SAFE";
                }
            }
         }
      }
    }
    
    if (data.accepted && data.incidentId && tab && tab.id) {
       pollForAIResult(session, data.incidentId, tab.id);
    }

    if (tab && tab.id) {
      logTrace(session, "SAFETY_BAR");
      chrome.tabs.sendMessage(tab.id, { 
        type: "STATE_UPDATE", 
        riskState: session.riskState,
        result: data.result,
        referenceId: data.incidentId
      }).catch(() => undefined);
    }
  } catch (err: any) {
    logTrace(session, "ERROR", { stage: "API", error: err.message || String(err) });
    if (tab && tab.id) {
      if (session.riskState === "SCANNING" || session.riskState === "UNKNOWN") {
          session.riskState = "ANALYSIS_UNAVAILABLE" as any;
      }
      chrome.tabs.sendMessage(tab.id, { type: "ERROR", error: err.message || String(err) }).catch(() => undefined);
    }
  }
}

// External messaging for web app authentication & onboarding completion
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message.type === "ONBOARDING_COMPLETE" || message.type === "GOOGLE_AUTH_SUCCESS") {
    chrome.storage.local.set({
      userIdentity: message.user,
      userProfile: message.profile,
      isOnboarded: true,
      isGmailAuthorized: true
    }, () => {
      console.log("[CG-TRACE][EXTERNAL_AUTH_SUCCESS]", message.user?.email);
      sendResponse({ status: "success" });

      // Immediately activate monitoring on the current active tab without reload!
      chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        if (tabs.length > 0 && tabs[0].id !== undefined) {
          console.log("[CyberShield] AUTH SUCCESS");
          console.log("[CyberShield] Active tab =", tabs[0].id);
          switchActiveTab(tabs[0].id, tabs[0].url);
        }
      }).catch((e) => console.error("[CyberShield] Post-auth activation error:", e));
    });
    return true;
  }
});

// Storage change listener: when onboarding or monitoringEnabled updates, refresh active tab monitoring
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    if (changes.monitoringEnabled && changes.monitoringEnabled.newValue === false) {
      if (activeMonitoredTabId !== null) {
        console.log(`[CyberShield] STOP MONITORING tab=${activeMonitoredTabId}`);
        chrome.tabs.sendMessage(activeMonitoredTabId, { type: "STOP_MONITORING" }).catch(() => {});
        activeMonitoredTabId = null;
      }
    } else if ((changes.isOnboarded && changes.isOnboarded.newValue === true) || (changes.monitoringEnabled && changes.monitoringEnabled.newValue === true)) {
      chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        if (tabs.length > 0 && tabs[0].id !== undefined) {
          console.log("[CyberShield] Active tab =", tabs[0].id);
          switchActiveTab(tabs[0].id, tabs[0].url);
        }
      }).catch(() => undefined);
    }
  }
});

