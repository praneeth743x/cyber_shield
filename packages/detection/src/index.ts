import type { Category, DetectionResult, Signal, IncidentInput } from "@cyberguard/shared";

interface Rule {
  category: Category;
  terms: string[];
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  confidence: number;
  type: string;
}

// Semantic Topic Groups (not direct malicious indicators, just category)
const SEMANTIC_TOPICS: Record<string, { terms: string[], category: Category, weight: number }> = {
  gambling_core: { terms: ["casino", "bookmaker", "sportsbook", "satta matka", "live roulette", "sports betting"], category: "BETTING_GAMBLING", weight: 3 },
  gambling_secondary: { terms: ["jackpot", "slot machine", "blackjack table", "live dealer", "win real cash"], category: "BETTING_GAMBLING", weight: 1 },
  adult_core: { terms: ["porn", "sex", "escort", "nsfw"], category: "INAPPROPRIATE_CONTENT", weight: 3 },
  adult_secondary: { terms: ["18+", "age-restricted", "explicit adult"], category: "INAPPROPRIATE_CONTENT", weight: 1 }
};

// Security Threat Rules (these indicate risk, not just category)
const THREAT_RULES = [
  { terms: ["verify your account", "urgent action required", "account suspended", "secure login", "verify identity"], risk: "HIGH" },
  { terms: ["download installer", "virus detected", "system infected", "click here to clean"], risk: "CRITICAL" },
  { terms: ["claim free giftcard", "you are the winner", "urgent wire transfer", "double your money"], risk: "HIGH" },
  { terms: ["guaranteed return", "unregistered broker", "bitcoin multiplier"], risk: "HIGH" }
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
  "adobe.com", "npmjs.com"
];

const BETTING_PLATFORM_DOMAINS = [
  "1xlite", "1xbet", "bet365", "bet24", "betway", "dafabet", "melbet", "mostbet",
  "fairplay", "sky247", "lotus365", "parimatch", "cricbet", "playinexch", "casinoclub",
  "win55", "stake.com", "stake.bet"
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

  const categoryScores: Record<string, number> = {};
  
  for (const [key, topic] of Object.entries(SEMANTIC_TOPICS)) {
    let matches = 0;
    for (const term of topic.terms) {
      if (haystack.includes(term.toLowerCase())) matches++;
    }
    if (matches > 0) {
       categoryScores[topic.category] = (categoryScores[topic.category] || 0) + (matches * topic.weight);
    }
  }

  let finalCat: Category | "UNKNOWN" = "UNKNOWN";
  let maxCatScore = 0;
  
  for (const [cat, score] of Object.entries(categoryScores)) {
    if (score >= 4 && score > maxCatScore) { 
      maxCatScore = score;
      finalCat = cat as Category;
    }
  }

  // Domain pattern match for actual betting platforms
  const BETTING_DOMAIN_REGEX = /(^|[-.\/])(bet|bets|betting|casino|casinos|gambling|satta|matka|sportsbook|bookmaker|poker|slots|jackpot|roulette|aviator|rummy|winzo|daman|91club|1xbet|bet365|stake|parimatch|dafabet|melbet|mostbet|fairplay|lotus365|sky247|1win|22bet|linebet|megapari|pinup|cricbet|playinexch|casinoclub|win55|bcgame|bc-game|888casino|paddypower|ladbrokes|bwin|unibet|williamhill|betonline|bovada|draftkings|fanduel|betmgm)([-.\/]|$)/i;
  const BETTING_PATH_REGEX = /(^\/|\/)(casino|sportsbook|sports-betting|live-casino|satta-matka|poker|slots|aviator|dragon-vs-tiger|color-prediction)(\/|$)/i;

  const isBettingPlatformDomain = !isKnownSafeDomain && (
    BETTING_DOMAIN_REGEX.test(hostname) ||
    hostname.endsWith(".bet") ||
    hostname.endsWith(".casino") ||
    hostname.endsWith(".gambling") ||
    BETTING_PATH_REGEX.test(urlPath)
  );
  if (isBettingPlatformDomain) {
    finalCat = "BETTING_GAMBLING";
    maxCatScore = Math.max(maxCatScore, 10);
    maxRiskConf = Math.max(maxRiskConf, 0.95);
  }

  if (finalCat !== "UNKNOWN") {
     signals.push({
        type: "SEMANTIC_CONTENT_MATCH",
        source: "backend-detection",
        timestamp: Date.now(),
        confidence: Math.min(1.0, maxCatScore / 10),
        evidence: { score: maxCatScore },
        sessionId: session.sessionId || "unknown",
        documentId: session.currentDocumentId || "unknown",
        signalId: "sig_" + Math.random().toString(36).substring(2, 10),
        category: finalCat,
        description: `Content pattern matched category ${finalCat.toLowerCase().replace(/_/g, " ")}.`,
        metadata: {}
      } as Signal);

     // Only elevate risk if NOT a known safe domain AND (is a betting platform OR has transactional gambling terms)
     if (!isKnownSafeDomain) {
       const hasTransactionalTerms = ["deposit cash", "withdrawal request", "signup bonus", "win real cash", "play for money"].some(t => haystack.includes(t));
       if (isBettingPlatformDomain || (finalCat === "BETTING_GAMBLING" && hasTransactionalTerms) || finalCat === "PHISHING" || finalCat === "MALWARE") {
         maxRiskConf = Math.max(maxRiskConf, 0.88);
       }
     }
  }

  // 3. THREAT CONTENT ANALYSIS (Phishing/Scam/Malware words)
  if (!isKnownSafeDomain) {
    for (const rule of THREAT_RULES) {
      if (rule.terms.some(t => haystack.includes(t.toLowerCase()))) {
        const conf = rule.risk === "CRITICAL" ? 0.9 : 0.8;
        maxRiskConf = Math.max(maxRiskConf, conf);
        signals.push({
          type: "THREAT_KEYWORD_MATCH",
          source: "backend-detection",
          timestamp: Date.now(),
          confidence: conf,
          evidence: { matched: true },
          sessionId: session.sessionId || "unknown",
          documentId: session.currentDocumentId || "unknown",
          signalId: "sig_" + Math.random().toString(36).substring(2, 10),
          description: `High-risk semantic patterns detected.`,
          metadata: {}
        } as Signal);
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


