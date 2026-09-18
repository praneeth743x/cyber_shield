import { z } from "zod";

export const categories = [
  "PHISHING",
  "MALWARE",
  "ONLINE_SCAM",
  "FINANCIAL_FRAUD",
  "BETTING_GAMBLING",
  "UNAUTHORIZED_REDIRECT",
  "INAPPROPRIATE_CONTENT",
  "PIRACY",
  "GAMBLING"
] as const;

export enum ThreatCategoryEnum {
  SAFE = "safe",
  BANKING_PHISHING = "banking_phishing",
  KYC_PHISHING = "kyc_phishing",
  PAYMENT_FRAUD = "payment_fraud",
  CUSTOMER_CARE_SCAM = "customer_care_scam",
  SHOPPING_SCAM = "shopping_scam",
  INVESTMENT_SCAM = "investment_scam",
  JOB_SCAM = "job_scam",
  LOAN_SCAM = "loan_scam",
  GOVERNMENT_IMPERSONATION = "government_impersonation",
  ECHALLAN_SCAM = "echallan_scam",
  COURIER_SCAM = "courier_scam",
  REFUND_SCAM = "refund_scam",
  RECHARGE_BILL_SCAM = "recharge_bill_scam",
  CREDENTIAL_PHISHING = "credential_phishing",
  FAKE_CAPTCHA = "fake_captcha",
  MALICIOUS_DOWNLOAD = "malicious_download",
  MALVERTISING = "malvertising",
  SEARCH_ENGINE_FRAUD = "search_engine_fraud",
  BROWSER_NOTIFICATION_SCAM = "browser_notification_scam",
  TECH_SUPPORT_SCAM = "tech_support_scam",
  FAKE_ANTIVIRUS = "fake_antivirus",
  GIVEAWAY_SCAM = "giveaway_scam",
  LOTTERY_SCAM = "lottery_scam",
  FORCED_REDIRECT = "forced_redirect",
  POPUNDER_REDIRECT = "popunder_redirect",
  URL_IMPERSONATION = "url_impersonation",
  TYPOSQUATTING = "typosquatting",
  FAKE_BROWSER_UPDATE = "fake_browser_update",
  FAKE_DOCUMENT_VIEWER = "fake_document_viewer",
  IDENTITY_HARVESTING = "identity_harvesting",

  // MALWARE
  MALWARE = "malware",
  MALICIOUS_APK = "malicious_apk",
  MALICIOUS_SCRIPT = "malicious_script",

  // PIRACY
  PIRACY = "piracy",
  MOVIE_PIRACY = "movie_piracy",
  TV_PIRACY = "tv_piracy",
  SPORTS_STREAMING_PIRACY = "sports_streaming_piracy",
  MUSIC_PIRACY = "music_piracy",
  SOFTWARE_PIRACY = "software_piracy",
  GAME_PIRACY = "game_piracy",
  BOOK_PIRACY = "book_piracy",
  UNAUTHORIZED_STREAMING = "unauthorized_streaming",
  TORRENT_PIRACY = "torrent_piracy",

  // GAMBLING
  GAMBLING = "gambling",
  ILLEGAL_BETTING = "illegal_betting",

  // OTHER
  SEXTORTION = "sextortion",
  SOCIAL_IMPERSONATION = "social_impersonation",
  TASK_SCAM = "task_scam",
  WORK_FROM_HOME_SCAM = "work_from_home_scam"
}

export interface ThreatEvidence {
  type: "url" | "domain" | "content" | "dom" | "behavior" | "navigation" | "redirect" | "download" | "reputation";
  signal: string;
  weight?: number;
  description?: string;
  metadata?: any;
}

export interface ThreatAssessment {
  category: string;
  subcategory?: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  confidence: number;
  reasons: string[];
  evidence?: ThreatEvidence[];
  assessmentType?: "current_page" | "pre_click" | "navigation" | "destination";
  sourceUrl?: string;
  destinationUrl?: string;
  isDynamicDestination?: boolean;
  timestamp: number;
}

export interface ThreatState {
  currentThreat?: ThreatAssessment;
  preClickThreat?: ThreatAssessment;
  destinationThreat?: ThreatAssessment;
  lastNavigationThreat?: ThreatAssessment;
}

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
  threatState?: ThreatState;
  navigationChain?: string[];
  originUrl?: string;
  originDomain?: string;
  redirectLineage?: string;
  lastSecuritySnapshot?: PageSecuritySnapshot;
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
  screenshot: z.string().optional().nullable(),
  userToken: z.union([z.string(), z.record(z.any()), z.any()]).optional().nullable(),
  securitySnapshot: z.any().optional().nullable()
});

export type IncidentInput = z.infer<typeof incidentInput>;

export interface DocumentMetadata {
  url: string;
  origin: string;
  hostname: string;
  pathname: string;
  query: string;
  title: string;
  canonicalUrl?: string;
  metaDescription?: string;
  language?: string;
  textLength: number;
}

export interface FormSignal {
  action: string;
  method: string;
  isCrossOrigin: boolean;
  hasPasswordField: boolean;
  hasEmailField: boolean;
  hasOtpField: boolean;
  hasPaymentField: boolean;
  hasBankField: boolean;
  hasWalletField: boolean;
  inputTypes: string[];
  hiddenFieldCount: number;
}

export interface LinkSignal {
  totalLinks: number;
  crossOriginCount: number;
  javascriptUrlCount: number;
  downloadCount: number;
  suspiciousRedirectCount: number;
  mismatchedAnchorCount: number;
  sampleSuspiciousLinks: string[];
}

export interface ScriptSignal {
  totalScripts: number;
  inlineCount: number;
  externalCount: number;
  suspiciousPatterns: string[];
  externalDomains: string[];
}

export interface IframeSignal {
  totalIframes: number;
  crossOriginCount: number;
  hiddenCount: number;
  sources: string[];
}

export interface OverlaySignal {
  overlayDetected: boolean;
  isFullScreen: boolean;
  isTransparent: boolean;
  zIndex: number;
  elementTag?: string;
}

export interface RuntimeSecuritySignal {
  type: string;
  detail: string;
  targetUrl?: string;
  timestamp: number;
}

export interface PageSecuritySnapshot {
  scanId: string;
  tabId: number;
  documentId: string;
  url: string;
  timestamp: number;
  metadata: DocumentMetadata;
  domStats: {
    totalElements: number;
    formsCount: number;
    inputsCount: number;
    buttonsCount: number;
    linksCount: number;
    scriptsCount: number;
    iframesCount: number;
    imagesCount: number;
  };
  forms: FormSignal[];
  links: LinkSignal;
  scripts: ScriptSignal;
  iframes: IframeSignal;
  overlay: OverlaySignal;
  runtimeSignals: RuntimeSecuritySignal[];
  localRiskScore: number;
  detectedCategories: string[];
}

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
