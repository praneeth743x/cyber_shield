import type { Category, ReportabilityStateType, SecuritySession, Signal } from "@cyberguard/shared";
import { getNCRPRouteForCategory, NCRPRouteConfig } from "./ncrpRoutes";

export interface ReportabilityEvaluationInput {
  session: SecuritySession;
  category: Category | "UNKNOWN";
  categoryConfidence: number;
  securityDecision: "SAFE" | "SUSPICIOUS" | "HIGH_RISK" | "CONFIRMED_THREAT" | "WARNING";
  threatSignals: Signal[];
  redirectChain?: string[];
  downloadEvents?: any[];
  aiAssessment?: {
    isSuspicious?: boolean;
    severity?: string;
    indicators?: string[];
    reason?: string;
  };
}

export interface ReportabilityResult {
  state: ReportabilityStateType;
  isReportable: boolean;
  ncrpRoute: NCRPRouteConfig;
  reason: string;
  evidenceSummary: {
    hasPhishingIndicator: boolean;
    hasFinancialFraudIndicator: boolean;
    hasMalwareIndicator: boolean;
    hasUnauthorizedRedirect: boolean;
    hasCovertDownload: boolean;
    signalCount: number;
  };
}

export function evaluateReportability(input: ReportabilityEvaluationInput): ReportabilityResult {
  const { session, category, securityDecision, threatSignals, redirectChain = [], downloadEvents = [], aiAssessment } = input;
  const ncrpRoute = getNCRPRouteForCategory(category);

  // Evidence extractors
  const hasPhishingIndicator = threatSignals.some(s => s.type === "PHISHING_URL" || s.type === "CREDENTIAL_HARVESTING" || s.type === "FAKE_LOGIN_FORM");
  const hasFinancialFraudIndicator = threatSignals.some(s => s.type === "FINANCIAL_FRAUD" || s.type === "PAYMENT_GATEWAY_SPOOF" || s.type === "DECEPTIVE_BANKING");
  const hasMalwareIndicator = threatSignals.some(s => s.type === "MALWARE_DOWNLOAD" || s.type === "SUSPICIOUS_EXECUTABLE");
  const hasUnauthorizedRedirect = redirectChain.length > 2 || threatSignals.some(s => s.type === "UNAUTHORIZED_REDIRECT");
  const hasCovertDownload = downloadEvents.length > 0 || threatSignals.some(s => s.type === "AUTO_DOWNLOAD");

  const evidenceSummary = {
    hasPhishingIndicator,
    hasFinancialFraudIndicator,
    hasMalwareIndicator,
    hasUnauthorizedRedirect,
    hasCovertDownload,
    signalCount: threatSignals.length
  };

  // Rule 1: CATEGORY_DETECTED != CYBERCRIME
  // Category alone (like BETTING_GAMBLING or ADULT_CONTENT) without cybercrime evidence is NOT reportable to NCRP
  if (category === "BETTING_GAMBLING" || category === "INAPPROPRIATE_CONTENT") {
    if (!hasPhishingIndicator && !hasFinancialFraudIndicator && !hasMalwareIndicator && securityDecision !== "CONFIRMED_THREAT" && securityDecision !== "HIGH_RISK") {
      return {
        state: "NOT_REPORTABLE",
        isReportable: false,
        ncrpRoute,
        reason: `Category '${category}' detected, but no actionable evidence of illegal cybercrime, phishing, or financial fraud was found.`,
        evidenceSummary
      };
    }
  }

  // Rule 2: SAFE sessions are NOT_REPORTABLE
  if (securityDecision === "SAFE") {
    return {
      state: "NOT_REPORTABLE",
      isReportable: false,
      ncrpRoute,
      reason: "Session classified as SAFE. No reportable cybercrime indicators detected.",
      evidenceSummary
    };
  }

  // Rule 3: CONFIRMED_THREAT or HIGH_RISK with strong evidence -> REPORTABLE_INCIDENT
  if (securityDecision === "CONFIRMED_THREAT" || (securityDecision === "HIGH_RISK" && (hasPhishingIndicator || hasFinancialFraudIndicator || hasMalwareIndicator))) {
    return {
      state: "REPORTABLE_INCIDENT",
      isReportable: true,
      ncrpRoute,
      reason: `Confirmed high-severity threat detected (${category}). Evidence package generated for official NCRP reporting.`,
      evidenceSummary
    };
  }

  // Rule 4: SUSPICIOUS or HIGH_RISK without full proof -> REPORT_RECOMMENDED
  if (securityDecision === "SUSPICIOUS" || securityDecision === "HIGH_RISK" || securityDecision === "WARNING") {
    return {
      state: "REPORT_RECOMMENDED",
      isReportable: true,
      ncrpRoute,
      reason: `Suspicious activity detected on ${session.currentUrl}. Review recommended prior to NCRP submission.`,
      evidenceSummary
    };
  }

  // Default fallback
  return {
    state: "NOT_REPORTABLE",
    isReportable: false,
    ncrpRoute,
    reason: "Insufficient evidence for cybercrime portal submission.",
    evidenceSummary
  };
}
