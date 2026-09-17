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
  // PIRACY
  movie_piracy: { terms: ["free movie download", "watch movie online free", "camrip", "hdrip 1080p", "web-dl movie", "download full movie free", "bollywood movie download", "hollywood movie download"], category: "PIRACY", subcategory: "movie_piracy", weight: 4 },
  tv_piracy: { terms: ["free tv series download", "download all episodes free", "watch season online free", "hd tv pack download"], category: "PIRACY", subcategory: "tv_piracy", weight: 4 },
  sports_piracy: { terms: ["free live sports stream", "watch epl live free", "ipl stream free online", "free ppv stream"], category: "PIRACY", subcategory: "sports_streaming_piracy", weight: 4 },
  music_piracy: { terms: ["free mp3 download album", "download full album zip", "flac torrent download"], category: "PIRACY", subcategory: "music_piracy", weight: 4 },
  software_piracy: { terms: ["cracked software free", "keygen activator", "license key bypass", "serial generator crack", "full cracked download"], category: "PIRACY", subcategory: "software_piracy", weight: 4 },
  game_piracy: { terms: ["cracked game download", "fitgirl repack free", "steam rip cracked", "game crack fix"], category: "PIRACY", subcategory: "game_piracy", weight: 4 },
  book_piracy: { terms: ["free pdf ebook download", "epub torrent free", "libgen book download"], category: "PIRACY", subcategory: "book_piracy", weight: 4 },
  torrent_piracy: { terms: ["magnet:?xt=", "torrent file download", "piratebay mirror", "1337x torrent", "yts torrent", "rarbg torrent", "nyaa torrent"], category: "PIRACY", subcategory: "torrent_piracy", weight: 5 },

  // GAMBLING / BETTING
  gambling_core: { terms: ["casino", "bookmaker", "bookmakers", "sportsbook", "satta matka", "live roulette", "sports betting", "betting app", "betting apps", "betting site", "betting sites", "top betting", "best betting", "satta king", "kalyan matka", "dragon vs tiger", "color prediction game", "aviator crash game"], category: "BETTING_GAMBLING", subcategory: "illegal_betting", weight: 4 },
  gambling_secondary: { terms: ["jackpot", "slot machine", "blackjack table", "live dealer", "win real cash", "instant withdrawal betting", "claim offer", "welcome bonus"], category: "BETTING_GAMBLING", subcategory: "illegal_betting", weight: 2 },

  // PHISHING & FRAUD
  banking_phishing: { terms: ["verify your bank account", "update netbanking password", "sbi account suspended", "hdfc kyc update", "icici security alert"], category: "PHISHING", subcategory: "banking_phishing", weight: 5 },
  kyc_phishing: { terms: ["pancard kyc mandatory", "aadhaar kyc update required", "complete kyc verification now", "sim card block alert"], category: "PHISHING", subcategory: "kyc_phishing", weight: 5 },
  financial_fraud: { terms: ["guaranteed investment return", "double your crypto in 24h", "bitcoin multiplier", "unregistered broker trade", "refund processed click here"], category: "FINANCIAL_FRAUD", subcategory: "investment_scam", weight: 4 },

  // MALWARE
  malware_download: { terms: ["download installer now", "flash player update required", "codec required to play video", "browser update mandatory", "pc infected call support"], category: "MALWARE", subcategory: "malicious_download", weight: 5 },

  // ADULT / INAPPROPRIATE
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


