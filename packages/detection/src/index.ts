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
  gambling_core: { terms: ["casino", "bookmaker", "sportsbook", "betting", "wager"], category: "BETTING_GAMBLING", weight: 3 },
  gambling_secondary: { terms: ["odds", "jackpot", "lottery", "roulette", "blackjack", "slots", "bonus", "deposit"], category: "BETTING_GAMBLING", weight: 1 },
  adult_core: { terms: ["porn", "sex", "escort", "nsfw"], category: "INAPPROPRIATE_CONTENT", weight: 3 },
  adult_secondary: { terms: ["18+", "age-restricted", "explicit"], category: "INAPPROPRIATE_CONTENT", weight: 1 }
};

// Security Threat Rules (these indicate risk, not just category)
const THREAT_RULES = [
  { terms: ["verify your account", "urgent action required", "account suspended", "secure login", "verify identity"], risk: "HIGH" },
  { terms: ["download installer", "virus detected", "system infected", "click here to clean"], risk: "CRITICAL" },
  { terms: ["claim free giftcard", "you are the winner", "urgent wire transfer", "double your money"], risk: "HIGH" },
  { terms: ["guaranteed return", "unregistered broker", "bitcoin multiplier"], risk: "HIGH" }
];

export function generateSignals(session: any): DetectionResult {
  const signals: Signal[] = [];
  
  if (!session || !session.events) {
    return { signals, preliminaryRisk: "LOW", category: "UNKNOWN" };
  }

  const events = session.events || [];
  
  // 1. BEHAVIORAL RISK ANALYSIS
  const hasRedirects = events.filter((e: any) => e.type === "REDIRECT").length;
  const hasSuspiciousForms = events.some((e: any) => e.type === "FORM_SUBMIT" || e.type === "SUSPICIOUS_FORM" || e.context?.reason === "suspicious_form");
  const hasDownloads = events.some((e: any) => e.type === "DOWNLOAD_INITIATED" || e.type === "AUTOMATIC_DOWNLOAD");

  let maxRiskConf = 0;
  let riskClassification: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "LOW";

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
    // Threshold for category classification is raised to 4. 
    // This requires at least one core keyword (weight 3) AND one secondary keyword (weight 1),
    // OR multiple core keywords. This prevents a single word like 'betting' in the title 
    // from instantly classifying a generic page.
    if (score >= 4 && score > maxCatScore) { 
      maxCatScore = score;
      finalCat = cat as Category;
    }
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
        description: `Semantic analysis indicates ${finalCat.toLowerCase().replace(/_/g, " ")}.`,
        metadata: {}
      } as Signal);
  }

  // 3. THREAT CONTENT ANALYSIS (Phishing/Scam/Malware words)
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

  if (maxRiskConf >= 0.90) riskClassification = "CRITICAL";
  else if (maxRiskConf >= 0.85) riskClassification = "HIGH";
  else if (maxRiskConf >= 0.60) riskClassification = "MEDIUM";

  return {
    signals,
    preliminaryRisk: riskClassification,
    category: finalCat
  };
}
