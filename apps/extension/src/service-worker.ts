const BACKEND_BASE = "http://localhost:3000";
const API_ENDPOINT = `${BACKEND_BASE}/api/incidents`;

const sessions = new Map<number, SecuritySession>();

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
  const bettingKeywords = [
    "1xbet", "1xlite", "1x", "betting", "bet", "casino", "gambling", "slots", "poker", 
    "roulette", "satta", "matka", "khelo", "parimatch", "stake", "bet365", "bet24", "betway",
    "dafabet", "melbet", "mostbet", "fairplay", "sky247", "lotus365", "aviator", "cricbet"
  ];
  if (bettingKeywords.some(kw => currentUrl.includes(kw)) || event.type === "DEMO_TRIGGER" || event.context?.type === "ILLEGAL_BETTING") {
    addSignal(session, "ILLEGAL_BETTING", 0.98, "Illegal betting/gambling platform detected", event);
  }
}

function calculateSessionRisk(session: SecuritySession) {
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
    
    riskScore += sig.confidence * 10;
    evidenceIds.push(sig.signalId);
  }

  let state: typeof session.riskState = "UNKNOWN";
  
  if (hasBetting) {
    state = "WARNING";
    reasons.push("Illegal betting/gambling platform detected.");
  } else if (hasUnexpectedNav && !hasMaliciousMechanics) {
    // Just a promotional redirect
    state = "SUSPICIOUS";
    reasons.push("Unexpected navigation or promotional redirect.");
  }
  
  if (hasUnexpectedNav && hasMaliciousMechanics) {
    state = "HIGH_RISK";
    reasons.push("Multiple suspicious navigation and potentially malicious behaviors detected.");
  }
  
  if (hasMultipleRedirects && hasMaliciousMechanics) {
    state = "HIGH_RISK";
    reasons.push("High-risk behavioral chain strongly consistent with unsafe payload delivery.");
  }
  
  if (state !== "UNKNOWN" && session.riskState !== "HIGH_RISK" && session.riskState !== "CONFIRMED_THREAT") {
    session.riskState = state;
    session.classification = state;
    session.riskScore = riskScore;
    console.log(`[CG-TRACE][FAST_PATH] Risk elevated to ${state}. Reasons: ${reasons.join(" ")}`);
    
    // Broadcast to UI immediately (Fast Path)
    chrome.tabs.sendMessage(session.tabId, {
      type: "STATE_UPDATE",
      sessionId: session.sessionId,
      riskState: session.riskState,
      result: {
        category: session.riskState,
        confidence: riskScore / 50 > 1 ? 0.99 : riskScore / 50,
        signals: [{ description: reasons.join(" ") }]
      }
    }).catch(() => {});
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  sessions.delete(tabId);
});

chrome.tabs.onCreated.addListener((tab) => {
  const session = createSession(tab.id!, tab.url);
  
  if (tab.id && tab.openerTabId) {
    const openerSession = sessions.get(tab.openerTabId);
    if (openerSession) {
      appendEvent(session, {
        eventId: Math.random().toString(36).substring(2, 10),
        timestamp: Date.now(),
        type: "POPUP_OPENED",
        source: "chrome.tabs",
        context: { sourceSessionId: openerSession.sessionId, sourceTabId: tab.openerTabId }
      });
      logTrace(session, "POPUP_OPENED");
    }
  }
});

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId === 0) {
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
    let session = sessions.get(details.tabId);
    if (!session) session = createSession(details.tabId, details.url);
    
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
  }
});

chrome.downloads.onCreated.addListener((downloadItem) => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].id) {
      const session = sessions.get(tabs[0].id);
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
        triggerScan(session, tabs[0]);
      }
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (!tabId) return;
  
  let session = sessions.get(tabId);
  if (!session) session = createSession(tabId, sender.tab?.url);
  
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
    }
  } else if (message.type === "SUBMIT_REPORT" || message.type === "INITIATE_NCRP_REPORT") {
    logTrace(session, "GMAIL_REPORT_INITIATED", { incidentId: session.sessionId });
    session.riskState = "REPORT_SENDING" as any;

    // Send Step 2 update to tab: Connecting & Sending...
    chrome.tabs.sendMessage(tabId, {
      type: "STATE_UPDATE",
      riskState: "REPORT_SENDING",
      sessionId: session.sessionId
    }).catch(() => undefined);

    chrome.storage.local.get(["userProfile", "userIdentity", "isGmailAuthorized"], (storage) => {
      const p = storage.userProfile || {};
      const u = storage.userIdentity || {};

      const userProfile = {
        fullName: p.fullName || u.name || "Citizen",
        email: u.email || "",
        mobileNumber: p.mobileNumber || "",
        stateUT: p.stateUT || ""
      };

      if (!userProfile.email) {
        session.riskState = "REPORT_FAILED" as any;
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: "REPORT_FAILED",
          error: "Verified Google Email not found. Please click CyberGuard toolbar icon to complete one-time Google Verification."
        }).catch(() => undefined);
        return;
      }

      fetch(`${BACKEND_BASE}/api/user/send-gmail-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: userProfile.email,
          accessToken: u.token,
          incidentId: session.sessionId,
          targetUrl: session.currentUrl,
          category: session.category || "BETTING_GAMBLING",
          userProfile: p,
          nationalIdDoc: p.nationalIdDoc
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
            recipients: data.recipients,
            deliveryDetails: data.deliveryDetails,
            incidentId: data.incidentId
          }).catch(() => undefined);

          chrome.tabs.sendMessage(tabId, {
            type: "SHOW_TOAST",
            message: `📧 Official Incident Report & Evidence dispatched to Cybercrime Authorities via your Gmail (${data.recipients?.join(", ")})!`
          }).catch(() => undefined);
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
    chrome.tabs.sendMessage(tabId, { type: "STATE_UPDATE", riskState: session.riskState, sessionId: session.sessionId }).catch(() => undefined);
  }
});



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
        
        // 2. ENFORCE EVIDENCE FUSION: AI is supporting evidence. Do not let AI erase Fast Path signals.
        let finalRisk = session.riskState;
        if (data.severity === "CRITICAL" || data.severity === "HIGH") {
           // AI can escalate
           finalRisk = "WARNING";
        } else if (data.severity === "LOW" || data.severity === "MEDIUM") {
           // AI did not find a threat. Only downgrade to SAFE if we had no prior Fast Path risk.
           if (session.riskState === "SCANNING" || session.riskState === "UNKNOWN") {
               finalRisk = "SAFE";
           }
           // Otherwise, retain the existing HIGH_RISK or SUSPICIOUS state.
        }
        
        if (session.riskState !== "REPORTED") {
            session.riskState = finalRisk;
        }
        
        chrome.tabs.sendMessage(tabId, {
          type: "STATE_UPDATE",
          riskState: session.riskState,
          result: {
            category: data.category,
            signals: [{ description: data.severity === "LOW" || data.severity === "MEDIUM" ? "AI Deep Analysis found no additional visual threats." : "AI Deep Analysis confirmed threat." }]
          },
          referenceId: incidentId
        });
        
        logTrace(session, "AI_POLL_DONE", { incidentId, finalRisk });
      }
    } catch (e) {
      // Ignore network errors on poll
    }
  }, POLLING_INTERVAL);
}

async function triggerScan(session: SecuritySession, tab: chrome.tabs.Tab, forceReport = false) {
  if (session.currentUrl?.includes("cybercrime.gov.in") || tab.url?.includes("cybercrime.gov.in")) {
    console.log("[CG-TRACE][NCRP_PASSIVE_MODE] Threat scanning bypassed for cybercrime.gov.in domain.");
    return;
  }

  const storageData = await new Promise((resolve) => chrome.storage.local.get(["userIdentity", "isOnboarded"], resolve));
  const userToken = (storageData as any).userIdentity || null;
  const isOnboarded = (storageData as any).isOnboarded || false;

  if (!userToken || !userToken.email || !isOnboarded) {
    console.log("[CG-TRACE][ONBOARDING_REQUIRED] Scan skipped. Citizen Profile setup not complete.");
    return;
  }

  let screenshotDataUrl: string | undefined = undefined;

  logTrace(session, "SCREENSHOT_START");
  if (tab && tab.id && tab.active) {
    try {
      screenshotDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 50 });
      
        console.log(`[SCREENSHOT_CAPTURED] mimeType=image/jpeg byteLength=${screenshotDataUrl.length}`);
        logTrace(session, "SCREENSHOT_DONE", { bytes: screenshotDataUrl.length });

    } catch (e: any) {
      logTrace(session, "ERROR", { stage: "SCREENSHOT", error: e.message || String(e) });
    }
  }

  const requestBody = { session, userToken, screenshot: screenshotDataUrl };
  
  logTrace(session, "API_START");
  
  // Set UI state immediately to SCANNING for live user feedback (unless in an active threat/reporting flow)
  if (session.riskState !== "WARNING" && session.riskState !== "CONFIRMED_THREAT" && session.riskState !== "REPORTED" && session.riskState !== "REPORT_OTP_REQUIRED") {
      session.riskState = "SCANNING";
      if (tab && tab.id) {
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
         } else if (data.result.preliminaryRisk === "MEDIUM") {
            if (session.riskState !== "HIGH_RISK" && session.riskState !== "WARNING") {
                session.riskState = "SUSPICIOUS";
            }
         } else {
            if (session.riskState === "SCANNING" || session.riskState === "UNKNOWN") {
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
    });
    return true;
  }
});

