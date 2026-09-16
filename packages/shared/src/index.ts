import { z } from "zod";

export const categories = [
  "PHISHING",
  "MALWARE",
  "ONLINE_SCAM",
  "FINANCIAL_FRAUD",
  "BETTING_GAMBLING",
  "UNAUTHORIZED_REDIRECT",
  "INAPPROPRIATE_CONTENT",
  "OTHER_CYBERCRIME"
] as const;

export const severities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export type Category = (typeof categories)[number];
export type Severity = (typeof severities)[number];

export const SafetyBarState = {
  SAFE: "SAFE",
  SCANNING: "SCANNING",
  WARNING: "WARNING",
  REPORTED: "REPORTED"
} as const;

export type SafetyBarStateType = keyof typeof SafetyBarState;

export interface SecurityEvent {
  eventId: string;
  sessionId: string;
  tabId: number;
  frameId: number;
  documentId: string;
  timestamp: number;
  type: "CLICK" | "PRE_INTERACTION" | "USER_INTENT" | "NAVIGATION_START" | "REDIRECT" | "DOCUMENT_LOADED" | "DOM_MUTATION" | "DOWNLOAD_INITIATED" | "POPUP_OPENED" | "PRECLICK_SUSPICIOUS";
  source?: string;
  confidence?: number;
  context?: any;
}

export interface DocumentState {
  documentId: string;
  tabId: number;
  frameId: number;
  url: string;
  loadedAt: number;
  pageText?: string;
  pageTitle?: string;
}

export interface VisualEvidence {
  evidenceId: string;
  sessionId: string;
  tabId: number;
  documentId: string;
  timestamp: number;
  url: string;
  triggerReason: string;
  byteLength: number;
  hash?: string;
  screenshotDataUrl?: string;
}

export interface RedirectHop {
  url: string;
  status?: number;
  statusCode?: number;
  redirectType?: "HTTP_3XX" | "JS_LOCATION" | "WINDOW_OPEN" | "META_REFRESH" | "FINAL";
  targetUrl?: string;
  domain: string;
  isHttps: boolean;
  serverHeader?: string;
  durationMs?: number;
}

export interface RedirectRiskAnalysis {
  initialUrl: string;
  interaction?: "click" | "form_submit" | "js_redirect" | "window_open" | "meta_refresh" | string;
  predictedDestination?: string;
  finalDestination?: string;
  finalUrl: string;
  redirectChain?: RedirectHop[];
  chain: RedirectHop[];
  chainLength?: number;
  domainChanges?: number;
  httpsDowngrade?: boolean;
  javascriptRedirect?: boolean;
  hiddenOverlay?: boolean;
  dynamicDestination?: boolean;
  confidence?: number;
  risk?: "SAFE" | "SUSPICIOUS" | "HIGH_RISK" | "UNKNOWN";
  riskLevel: "SAFE" | "SUSPICIOUS" | "HIGH_RISK";
  riskScore?: number;
  score: number;
  riskReasons?: string[];
  reasons: string[];
  resolvedAt?: number;
  flags: {
    isHttpsDowngrade?: boolean;
    isIpAddress?: boolean;
    isExcessiveHops?: boolean;
    hasKnownMaliciousDomain?: boolean;
    hasBettingOrScamKeywords?: boolean;
    isPunycodeOrHomograph?: boolean;
    isHiddenOverlay?: boolean;
    isObfuscatedTarget?: boolean;
    isCircularRedirect?: boolean;
    isUnreachableOrTimedOut?: boolean;
  };
}

export interface SecuritySession {
  sessionId: string;
  tabId: number;
  currentDocumentId: string;
  currentUrl: string;
  events: SecurityEvent[];
  documents: DocumentState[];
  threatSignals: Signal[];
  riskState: "UNKNOWN" | "SAFE" | "SCANNING" | "SUSPICIOUS" | "HIGH_RISK" | "CONFIRMED_THREAT" | "ANALYSIS_UNAVAILABLE" | "WARNING" | "REPORTED" | "REPORT_DRAFTING" | "REPORT_SENDING" | "REPORT_SUCCESS" | "REPORT_FAILED" | "REPORT_OTP_REQUIRED" | "REPORT_SUBMITTING" | "REPORT_SUBMITTED";
  riskScore: number;
  category: Category | "UNKNOWN";
  categoryConfidence: number;
  classification: string;
  createdAt: number;
  lastUpdatedAt: number;
  isActive?: boolean;
  isChromeFocused?: boolean;
  currentTitle?: string;
  lastEventAt?: number;
  lastAnalysisAt?: number;
  lastScreenshotAt?: number;
  eventCount?: number;
  visualEvidence?: VisualEvidence[];
  lastRedirectRisk?: RedirectRiskAnalysis;
}

export interface StructuredDecision {
  category: Category | "UNKNOWN";
  categoryConfidence: number;
  securityRisk: "UNKNOWN" | "SAFE" | "SUSPICIOUS" | "HIGH_RISK" | "CONFIRMED_THREAT" | "WARNING" | "REPORTED";
  riskConfidence: number;
  behavior: {
    unexpectedNavigation: boolean;
    popup: boolean;
    download: boolean;
    redirectCount: number;
  };
  evidence: Signal[];
  aiAssessment?: {
    classification: string;
    confidence: number;
  };
  finalDecision: {
    classification: string;
    confidence: number;
  };
}

export const incidentInput = z.object({
  session: z.any(), // Accept the full session object
  screenshot: z.string().max(8_000_000).optional().nullable(),
  userToken: z.string().optional().nullable()
});

export type IncidentInput = z.infer<typeof incidentInput>;

export interface Signal {
  signalId: string;
  type: string;
  source: string;
  timestamp: number;
  confidence: number;
  evidence: any;
  sessionId: string;
  documentId: string;
  eventId?: string;
  category?: Category;
  description: string;
  metadata?: any;
}

export interface DetectionResult {
  signals: Signal[];
  preliminaryRisk: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  category: Category | "UNKNOWN";
}

export const aiAnalysisSchema = z.object({
  isSuspicious: z.boolean(),
  category: z.enum(categories),
  severity: z.enum(severities),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
  indicators: z.array(z.string()),
  recommendedAction: z.enum(["MONITOR", "WARN", "REPORT"])
});

export type AIAnalysisResult = z.infer<typeof aiAnalysisSchema>;

export const reportabilityStates = [
  "NOT_REPORTABLE",
  "REPORT_RECOMMENDED",
  "REPORTABLE_INCIDENT",
  "REPORT_PREPARING",
  "REPORT_PORTAL_AUTH_REQUIRED",
  "REPORT_OTP_REQUIRED",
  "REPORT_OTP_VERIFIED",
  "REPORT_SUBMITTING",
  "REPORT_SUBMITTED",
  "REPORT_OTP_FAILED",
  "REPORT_CAPTCHA_REQUIRED",
  "REPORT_PORTAL_UNAVAILABLE",
  "REPORT_SUBMISSION_FAILED",
  "REPORT_CANCELLED"
] as const;

export type ReportabilityStateType = (typeof reportabilityStates)[number];

export interface UserProfile {
  id?: string;
  fullName: string;
  mobileNumber: string;
  stateUT: string;
  email: string;
  googleId?: string;
  isOnboarded: boolean;
}

export interface EvidencePackage {
  incidentId: string;
  userId?: string;
  detectedAt: string;
  stateUT?: string;
  userProfile?: {
    fullName: string;
    mobileNumber: string;
    stateUT: string;
  };
  category: Category | "UNKNOWN";
  subCategory?: string;
  severity: Severity;
  confidence: number;
  currentUrl: string;
  originalUrl: string;
  redirectChain: string[];
  clickedElement?: string;
  userIntent?: string;
  popupEvents: any[];
  newTabEvents: any[];
  downloadEvents: any[];
  suspiciousDomains: string[];
  threatIntelligenceResults: any[];
  behavioralSignals: Signal[];
  signalProvenance: any[];
  screenshotEvidence?: string | null;
  pageContentEvidence?: string;
  aiAssessment?: any;
  finalSecurityDecision: string;
  explanation: string;
  ncrpRoute: string;
  ncrpPortalName: string;
}

export interface ReportingChannel {
  name: string;
  officialUrl: string;
  description: string;
  supportedCategories: Category[];
  submissionMode: "DIRECT_API" | "WEB_FORM" | "ASSISTED" | "MANUAL";
  isAutomatable: boolean;
  requiresAuthentication: boolean;
}
