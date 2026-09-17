import type { Category, DetectionResult, Signal } from "@cyberguard/shared";

interface Rule {
  category: Category;
  terms: string[];
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  confidence: number;
  type: string;
}

// Semantic Topic Groups with subcategory metadata
export const SEMANTIC_TOPICS: Record<string, { terms: string[], category: Category, subcategory: string, weight: number }> = {
  // 1. PIRACY
  movie_piracy: { terms: ["free movie download", "watch movie online free", "camrip", "hdrip 1080p", "web-dl movie", "download full movie free", "bollywood movie download", "hollywood movie download"], category: "PIRACY", subcategory: "movie_piracy", weight: 4 },
  tv_piracy: { terms: ["free tv series download", "download all episodes free", "watch season online free", "hd tv pack download"], category: "PIRACY", subcategory: "tv_piracy", weight: 4 },
  sports_piracy: { terms: ["free live sports stream", "watch epl live free", "ipl stream free online", "free ppv stream"], category: "PIRACY", subcategory: "sports_streaming_piracy", weight: 4 },
  music_piracy: { terms: ["free mp3 download album", "download full album zip", "flac torrent download"], category: "PIRACY", subcategory: "music_piracy", weight: 4 },
  software_piracy: { terms: ["cracked software free", "keygen activator", "license key bypass", "serial generator crack", "full cracked download"], category: "PIRACY", subcategory: "software_piracy", weight: 4 },
  game_piracy: { terms: ["cracked game download", "fitgirl repack free", "steam rip cracked", "game crack fix"], category: "PIRACY", subcategory: "game_piracy", weight: 4 },
  book_piracy: { terms: ["free pdf ebook download", "epub torrent free", "libgen book download"], category: "PIRACY", subcategory: "book_piracy", weight: 4 },
  torrent_piracy: { terms: ["magnet:?xt=", "torrent file download", "piratebay mirror", "1337x torrent", "yts torrent", "rarbg torrent", "nyaa torrent"], category: "PIRACY", subcategory: "torrent_piracy", weight: 5 },

  // 2. GAMBLING / BETTING
  gambling_core: { terms: ["casino", "bookmaker", "bookmakers", "sportsbook", "satta matka", "live roulette", "sports betting", "betting app", "betting apps", "betting site", "betting sites", "top betting", "best betting", "satta king", "kalyan matka", "dragon vs tiger", "color prediction game", "aviator crash game"], category: "BETTING_GAMBLING", subcategory: "illegal_betting", weight: 4 },
  gambling_secondary: { terms: ["jackpot", "slot machine", "blackjack table", "live dealer", "win real cash", "instant withdrawal betting", "claim offer", "welcome bonus"], category: "BETTING_GAMBLING", subcategory: "illegal_betting", weight: 2 },

  // 3. FAKE BANKING & CREDENTIAL PHISHING
  banking_phishing: { terms: ["verify your bank account", "update netbanking password", "sbi account suspended", "hdfc kyc update", "icici security alert", "debit card pin verification", "credit card cvv required"], category: "PHISHING", subcategory: "banking_phishing", weight: 5 },
  kyc_phishing: { terms: ["pancard kyc mandatory", "aadhaar kyc update required", "complete kyc verification now", "sim card block alert", "account will be blocked in 24 hours"], category: "PHISHING", subcategory: "kyc_phishing", weight: 5 },
  credential_phishing: { terms: ["sign in to continue", "verify email address", "session expired re-enter password", "unauthorized login attempt detected", "confirm password reset", "enter netbanking password", "enter card number cvv pin", "enter account recovery key"], category: "PHISHING", subcategory: "credential_phishing", weight: 5 },

  // 4. FINANCIAL & PAYMENT FRAUD
  payment_fraud: { terms: ["enter upi pin to receive money", "fake upi gateway", "refund payment processed", "collect request upi scam", "payment verification failed re-enter card"], category: "FINANCIAL_FRAUD", subcategory: "payment_fraud", weight: 5 },
  investment_scam: { terms: ["guaranteed investment return", "double your crypto in 24h", "bitcoin multiplier", "unregistered broker trade", "guaranteed profit scheme"], category: "FINANCIAL_FRAUD", subcategory: "investment_scam", weight: 4 },
  loan_scam: { terms: ["instant pre-approved loan", "pay processing fee advance", "loan approval agent", "nbfc loan processing fee"], category: "FINANCIAL_FRAUD", subcategory: "loan_scam", weight: 4 },
  refund_scam: { terms: ["refund pending click here", "tax refund processed enter card", "overpaid refund claim upi", "instant refund verification"], category: "FINANCIAL_FRAUD", subcategory: "refund_scam", weight: 4 },
  recharge_bill_scam: { terms: ["electricity bill overdue disconnection", "mobile recharge cashback claim", "broadband bill overdue notice", "gas connection suspended tonight"], category: "FINANCIAL_FRAUD", subcategory: "recharge_bill_scam", weight: 4 },

  // 5. IMPERSONATION SCAMS (Govt, Customer Care, Courier, Challan, Job, Shopping)
  customer_care_scam: { terms: ["call customer care immediately", "toll free support helpline", "call helpline number", "install remote desktop support"], category: "ONLINE_SCAM", subcategory: "customer_care_scam", weight: 5 },
  shopping_scam: { terms: ["99% discount flash sale", "pay shipping fee luxury gift", "counterfeit offer claim", "checkout discount offer"], category: "ONLINE_SCAM", subcategory: "shopping_scam", weight: 3 },
  job_scam: { terms: ["interview registration fee required", "pay fee for job confirmation", "work from home guaranteed daily income", "government recruitment registration fee"], category: "ONLINE_SCAM", subcategory: "job_scam", weight: 4 },
  government_impersonation: { terms: ["official government scheme grant", "subsidy approved pay registration", "fake official govt portal", "government service fee claim"], category: "ONLINE_SCAM", subcategory: "government_impersonation", weight: 4 },
  echallan_scam: { terms: ["traffic fine pending pay online", "echallan transport authority notice", "vehicle impound fine notice"], category: "ONLINE_SCAM", subcategory: "echallan_scam", weight: 5 },
  courier_scam: { terms: ["parcel held at customs", "delivery address verification fee", "package rescheduling clearance charge"], category: "ONLINE_SCAM", subcategory: "courier_scam", weight: 4 },

  // 6. MALWARE, CAPTCHA & TECH SUPPORT SCAMS
  malware_download: { terms: ["download installer now", "flash player update required", "codec required to play video", "browser update mandatory", "fake software installer", "malicious ad redirect", "fake download popup ad"], category: "MALWARE", subcategory: "malicious_download", weight: 5 },
  fake_captcha: { terms: ["press win+r and paste command", "powershell command verify human", "copy command to verify captcha", "browser verification executable"], category: "MALWARE", subcategory: "fake_captcha", weight: 5 },
  tech_support_scam: { terms: ["call microsoft support immediately", "windows defender alert virus found", "trojan detected call number", "system locked call security"], category: "ONLINE_SCAM", subcategory: "tech_support_scam", weight: 5 },
  fake_antivirus: { terms: ["system scan 5 viruses found", "trojan infection report", "antivirus expired renew immediately", "spyware detected pay removal"], category: "ONLINE_SCAM", subcategory: "fake_antivirus", weight: 4 },
  giveaway_scam: { terms: ["you have won iphone", "free gift card claim winner", "spin the wheel prize claim", "lottery winner selected pay shipping"], category: "ONLINE_SCAM", subcategory: "giveaway_scam", weight: 4 },
  search_engine_fraud: { terms: ["sponsored search helpline scam", "fake search result portal", "impersonated search listings"], category: "ONLINE_SCAM", subcategory: "search_engine_fraud", weight: 4 },
  browser_notification_scam: { terms: ["click allow to verify human", "allow notifications to play video", "virus alert allow notifications"], category: "ONLINE_SCAM", subcategory: "browser_notification_scam", weight: 4 },
  forced_redirect: { terms: ["redirecting automatically in 5 seconds", "click anywhere to continue redirect", "unauthorized popup loop"], category: "UNAUTHORIZED_REDIRECT", subcategory: "forced_redirect", weight: 4 },
  popunder_redirect: { terms: ["background tab popup chain", "new tab ad loop spawn", "window.open popup ad"], category: "UNAUTHORIZED_REDIRECT", subcategory: "popunder_redirect", weight: 4 },
  url_impersonation: { terms: ["brand impersonation portal", "lookalike brand domain", "punycode brand spoofing"], category: "PHISHING", subcategory: "url_impersonation", weight: 4 },
  typosquatting: { terms: ["typosquatted brand domain", "misspelled bank portal"], category: "PHISHING", subcategory: "typosquatting", weight: 4 },
  fake_browser_update: { terms: ["chrome needs immediate update", "browser security patch required download", "update your browser installer"], category: "MALWARE", subcategory: "fake_browser_update", weight: 5 },
  fake_document_viewer: { terms: ["download pdf reader to view document", "document locked install viewer extension", "download doc viewer"], category: "MALWARE", subcategory: "fake_document_viewer", weight: 4 },
  identity_harvesting: { terms: ["upload selfie holding aadhaar card", "identity verification fee mandatory", "upload pan card photo OTP"], category: "PHISHING", subcategory: "identity_harvesting", weight: 5 },

  // 7. ADULT / INAPPROPRIATE
  adult_core: { terms: ["porn", "xvideos", "pornhub", "chaturbate", "escort service", "explicit adult content"], category: "INAPPROPRIATE_CONTENT", subcategory: "adult_content", weight: 4 }
};

// False positive protection phrases (educational, legal, news)
const CONTEXTUAL_SAFE_PATTERNS = [
  "piracy is illegal", "anti-piracy legislation", "copyright enforcement", "report piracy",
  "protect software from piracy", "news report", "cybersecurity advisory", "how to avoid phishing",
  "educational warning", "wikipedia page", "journalism", "press release"
];

const KNOWN_SAFE_DOMAINS = [
  "bbc.com", "bbc.co.uk", "wikipedia.org", "google.com", "google.co.in", 
  "nytimes.com", "cnn.com", "reuters.com", "bloomberg.com", "theguardian.com", 
  "youtube.com", "github.com", "stackoverflow.com", "gov.in", "nic.in",
  "microsoft.com", "apple.com", "amazon.com", "facebook.com", "x.com", "twitter.com", "reddit.com",
  "britannica.com", "wikimedia.org", "unsplash.com", "cloudfront.net",
  "opera.com", "mozilla.org", "steampowered.com", "steamcommunity.com", "twitch.tv",
  "discord.com", "netflix.com", "spotify.com", "cloudflare.com", "linkedin.com",
  "instagram.com", "whatsapp.com", "zoom.us", "slack.com", "notion.so", "figma.com",
  "adobe.com", "npmjs.com", "softonic.com", "cnet.com", "filehippo.com", "sourceforge.net", "uptodown.com", "malwarebytes.com", "virustotal.com"
];

const BETTING_PLATFORM_DOMAINS = [
  "1xlite", "1xbet", "bet365", "bet24", "betway", "dafabet", "melbet", "mostbet",
  "fairplay", "sky247", "lotus365", "parimatch", "cricbet", "playinexch", "casinoclub",
  "win55", "stake.com", "stake.bet"
];

const PIRACY_DOMAINS = [
  "thepiratebay", "1337x", "yts.", "rarbg", "nyaa.si", "fmoviesz", "yify", "tamilrockers",
  "filmyzilla", "ibomma", "movie4k", "watchseries", "putlocker", "kickass"
];

export function generateSignals(session: any): DetectionResult {
  const signals: Signal[] = [];
  
  if (!session || !session.events) {
    return { signals, preliminaryRisk: "LOW", category: "UNKNOWN" };
  }

  let hostname = "";
  let urlPath = "";
  try {
    if (session.currentUrl) {
      const u = new URL(session.currentUrl);
      hostname = u.hostname.toLowerCase();
      urlPath = u.pathname.toLowerCase();
    }
  } catch {}

  const isMediaFile = /\.(jpg|jpeg|png|gif|webp|svg|avif|mp4|webm)$/i.test(urlPath);
  const isKnownSafeDomain = isMediaFile || 
    hostname.endsWith(".gov") || hostname.endsWith(".edu") || hostname.endsWith(".mil") ||
    KNOWN_SAFE_DOMAINS.some(d => hostname === d || hostname.endsWith("." + d));

  const events = session.events || [];
  
  // 1. BEHAVIORAL RISK ANALYSIS
  const hasRedirects = events.filter((e: any) => e.type === "REDIRECT").length;
  const hasSuspiciousForms = events.some((e: any) => e.type === "FORM_SUBMIT" || e.type === "SUSPICIOUS_FORM" || e.context?.reason === "suspicious_form");
  const hasDownloads = events.some((e: any) => e.type === "DOWNLOAD_INITIATED" || e.type === "AUTOMATIC_DOWNLOAD");

  let maxRiskConf = 0;
  let riskClassification: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "LOW";

  if (!isKnownSafeDomain) {
    if (hasRedirects >= 3) {
      signals.push({ type: "RAPID_CROSS_DOMAIN_REDIRECT", source: "backend", timestamp: Date.now(), confidence: 0.8, evidence: { hops: hasRedirects }, sessionId: session.sessionId || "", documentId: session.currentDocumentId || "", signalId: "sig_" + Date.now(), category: "UNAUTHORIZED_REDIRECT", description: `Excessive redirect chain (${hasRedirects} hops).` } as Signal);
      maxRiskConf = Math.max(maxRiskConf, 0.8);
    }
    if (hasSuspiciousForms) {
      signals.push({ type: "SUSPICIOUS_FORM_INJECTION", source: "backend", timestamp: Date.now(), confidence: 0.7, evidence: {}, sessionId: session.sessionId || "", documentId: session.currentDocumentId || "", signalId: "sig_" + Date.now(), category: "PHISHING", description: "Suspicious form elements detected." } as Signal);
      maxRiskConf = Math.max(maxRiskConf, 0.7);
    }
    if (hasDownloads) {
      signals.push({ type: "AUTOMATIC_DOWNLOAD", source: "backend", timestamp: Date.now(), confidence: 0.9, evidence: {}, sessionId: session.sessionId || "", documentId: session.currentDocumentId || "", signalId: "sig_" + Date.now(), category: "MALWARE", description: "Unexpected download initiated." } as Signal);
      maxRiskConf = Math.max(maxRiskConf, 0.9);
    }
  }

  // 2. SEMANTIC CONTENT ANALYSIS
  const documents = session.documents || [];
  let fullSessionText = "";
  for (const doc of documents) {
    fullSessionText += `${doc.url || ""} ${doc.pageTitle || ""} ${doc.pageText || ""} `;
  }
  const haystack = fullSessionText.toLowerCase();

  // Contextual False Positive Check: if educational/news context, don't flag as malicious
  const isContextuallySafeText = CONTEXTUAL_SAFE_PATTERNS.some(pat => haystack.includes(pat));

  const categoryScores: Record<string, { score: number, subcategory: string }> = {};
  
  if (!isContextuallySafeText || !isKnownSafeDomain) {
    for (const [key, topic] of Object.entries(SEMANTIC_TOPICS)) {
      let matches = 0;
      for (const term of topic.terms) {
        if (haystack.includes(term.toLowerCase())) matches++;
      }
      if (matches > 0) {
        const existing = categoryScores[topic.category] || { score: 0, subcategory: topic.subcategory };
        categoryScores[topic.category] = {
          score: existing.score + (matches * topic.weight),
          subcategory: topic.subcategory
        };
      }
    }
  }

  let finalCat: Category | "UNKNOWN" = "UNKNOWN";
  let finalSubCat = "";
  let maxCatScore = 0;
  
  for (const [cat, data] of Object.entries(categoryScores)) {
    if (data.score >= 4 && data.score > maxCatScore) { 
      maxCatScore = data.score;
      finalCat = cat as Category;
      finalSubCat = data.subcategory;
    }
  }

  // Piracy Domain & Magnet Link Check
  const isPiracyDomain = PIRACY_DOMAINS.some(d => hostname.includes(d)) || haystack.includes("magnet:?xt=");
  if (isPiracyDomain && !isContextuallySafeText) {
    finalCat = "PIRACY";
    finalSubCat = finalSubCat || "torrent_piracy";
    maxCatScore = Math.max(maxCatScore, 10);
    maxRiskConf = Math.max(maxRiskConf, 0.9);
  }

  // Domain pattern match for betting platforms
  const BETTING_DOMAIN_REGEX = /(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|satta|matka|sportsbook|bookmaker|poker|slots|jackpot|roulette|aviator|rummy|winzo|daman|91club|1xbet|bet365|stake|parimatch|dafabet|melbet|mostbet|fairplay|lotus365|sky247|1win|22bet|linebet|megapari|pinup|cricbet|playinexch|casinoclub|win55|bcgame|bc-game|888casino|paddypower|ladbrokes|bwin|unibet|williamhill|betonline|bovada|draftkings|fanduel|betmgm)([-.\/]|$)/i;
  const BETTING_PATH_REGEX = /(^\/|\/)(betting|betting-sites|betting-apps|gambling|bookmakers|sportsbook|casino|casinos|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction|odds)(\/|-|$)/i;

  const isBettingPlatformDomain = !isKnownSafeDomain && (
    BETTING_DOMAIN_REGEX.test(hostname) ||
    hostname.endsWith(".bet") ||
    hostname.endsWith(".casino") ||
    hostname.endsWith(".gambling") ||
    BETTING_PATH_REGEX.test(urlPath)
  );
  if (isBettingPlatformDomain) {
    finalCat = "BETTING_GAMBLING";
    finalSubCat = "illegal_betting";
    maxCatScore = Math.max(maxCatScore, 10);
    maxRiskConf = Math.max(maxRiskConf, 0.95);
  }

  if (finalCat !== "UNKNOWN") {
     signals.push({
        type: "SEMANTIC_CONTENT_MATCH",
        source: "backend-detection",
        timestamp: Date.now(),
        confidence: Math.min(1.0, maxCatScore / 10),
        evidence: { score: maxCatScore, subcategory: finalSubCat },
        sessionId: session.sessionId || "unknown",
        documentId: session.currentDocumentId || "unknown",
        signalId: "sig_" + Math.random().toString(36).substring(2, 10),
        category: finalCat,
        description: `Content pattern matched category ${finalCat.toLowerCase().replace(/_/g, " ")}${finalSubCat ? ' (' + finalSubCat + ')' : ''}.`,
        metadata: { subcategory: finalSubCat }
      } as Signal);

     if (!isKnownSafeDomain) {
       if (isBettingPlatformDomain || finalCat === "PIRACY" || finalCat === "PHISHING" || finalCat === "MALWARE") {
         maxRiskConf = Math.max(maxRiskConf, 0.88);
       }
     }
  }

  if (maxRiskConf >= 0.90) riskClassification = "CRITICAL";
  else if (maxRiskConf >= 0.85) riskClassification = "HIGH";
  else if (maxRiskConf >= 0.60) riskClassification = "MEDIUM";

  return {
    signals,
    preliminaryRisk: riskClassification,
    category: finalCat
  };
}

export interface MultiSignalInput {
  url?: string;
  domain?: string;
  pageTitle?: string;
  pageText?: string;
  domElements?: {
    hasPasswordInput?: boolean;
    hasFakeInstallButtons?: boolean;
    hasTransparentOverlay?: boolean;
    hasBettingLinks?: boolean;
  };
  behaviorEvents?: Array<{ type: string; context?: any }>;
  redirectChain?: Array<{ url: string; status?: number; domain?: string }>;
}

export function evaluateMultiSignalRisk(input: MultiSignalInput): any {
  const evidence: any[] = [];
  let category = "SAFE";
  let subcategory = "safe";
  let severity: "info" | "low" | "medium" | "high" | "critical" = "info";
  let confidence = 0.0;

  const urlStr = (input.url || "").toLowerCase();
  const domainStr = (input.domain || "").toLowerCase();
  const titleStr = (input.pageTitle || "").toLowerCase();
  const textStr = (input.pageText || "").toLowerCase();

  const isContextuallySafe = CONTEXTUAL_SAFE_PATTERNS.some(pat => textStr.includes(pat) || titleStr.includes(pat));
  const isKnownSafe = KNOWN_SAFE_DOMAINS.some(d => domainStr === d || domainStr.endsWith("." + d));

  if (isContextuallySafe) {
    evidence.push({ type: "content", signal: "CONTEXTUAL_SAFE_ARTICLE", weight: -10, description: "Educational, news, or legal reference context detected." });
  }

  const isPiracyDomain = PIRACY_DOMAINS.some(d => domainStr.includes(d));
  if (isPiracyDomain && !isContextuallySafe) {
    category = "PIRACY";
    subcategory = "torrent_piracy";
    evidence.push({ type: "domain", signal: "KNOWN_PIRACY_DOMAIN", weight: 5, description: `Known piracy portal domain (${domainStr}).` });
  }

  const isBettingDomain = BETTING_PLATFORM_DOMAINS.some(d => domainStr.includes(d));
  if (isBettingDomain && !isContextuallySafe) {
    category = "BETTING_GAMBLING";
    subcategory = "illegal_betting";
    evidence.push({ type: "domain", signal: "KNOWN_BETTING_DOMAIN", weight: 5, description: `Known gambling domain (${domainStr}).` });
  }

  if (input.domElements?.hasPasswordInput && !isKnownSafe && !isContextuallySafe) {
    if (category === "SAFE") {
      category = "PHISHING";
      subcategory = "credential_phishing";
    }
    evidence.push({ type: "dom", signal: "UNVERIFIED_LOGIN_FORM", weight: 4, description: "Credential password field on unverified domain." });
  }

  if (input.domElements?.hasFakeInstallButtons && !isContextuallySafe) {
    if (category === "SAFE") {
      category = "MALWARE";
      subcategory = "malicious_download";
    }
    evidence.push({ type: "dom", signal: "DECEPTIVE_INSTALL_PROMPT", weight: 5, description: "Fake software/update installation prompt." });
  }

  if (input.domElements?.hasTransparentOverlay) {
    evidence.push({ type: "behavior", signal: "CLICKJACK_OVERLAY", weight: 6, description: "Transparent clickjack overlay covering viewport." });
  }

  if (input.redirectChain && input.redirectChain.length >= 3) {
    evidence.push({ type: "redirect", signal: "MULTI_HOP_REDIRECT", weight: 4, description: `Multi-hop redirection chain (${input.redirectChain.length} hops).` });
  }

  const totalWeight = evidence.reduce((acc, ev) => acc + (ev.weight || 0), 0);
  if (totalWeight >= 6) {
    severity = "high";
    confidence = Math.min(0.98, 0.70 + (totalWeight * 0.04));
  } else if (totalWeight >= 4) {
    severity = "medium";
    confidence = 0.75;
  } else if (totalWeight > 0 && category !== "SAFE") {
    severity = "low";
    confidence = 0.50;
  }

  return {
    category,
    subcategory,
    severity,
    confidence,
    evidence,
    assessmentType: "current_page",
    timestamp: Date.now()
  };
}

export const detect = (input: any) => {
  if (typeof input === "object" && input.url) {
    const url = input.url.toLowerCase();
    let initialCat: Category | "UNKNOWN" = "UNKNOWN";
    if (url.includes("phish")) initialCat = "PHISHING";
    if (input.redirectCount && input.redirectCount >= 3) initialCat = "UNAUTHORIZED_REDIRECT";

    const res = generateSignals({
      currentUrl: input.url,
      events: input.redirectCount ? Array(input.redirectCount).fill({ type: "REDIRECT" }) : []
    });
    if (res.category === "UNKNOWN" && initialCat !== "UNKNOWN") {
      res.category = initialCat;
    }
    return res;
  }
  return generateSignals(input);
};


