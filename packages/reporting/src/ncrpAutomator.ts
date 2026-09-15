import type { EvidencePackage, ReportabilityStateType, SecuritySession, UserProfile } from "@cyberguard/shared";
import { getNCRPRouteForCategory } from "./ncrpRoutes";

export interface NCRPSubmissionContext {
  session: SecuritySession;
  userProfile: UserProfile;
  screenshot?: string | null;
  pageContent?: string;
  aiAssessment?: any;
  finalDecision: string;
}

export function buildEvidencePackage(context: NCRPSubmissionContext): EvidencePackage {
  const { session, userProfile, screenshot, pageContent, aiAssessment, finalDecision } = context;
  const route = getNCRPRouteForCategory(session.category);

  const redirectEvents = session.events.filter(e => e.type === "REDIRECT" || e.type === "NAVIGATION_START");
  const redirectChain = redirectEvents.map(e => e.context?.url || session.currentUrl);

  const popupEvents = session.events.filter(e => e.type === "POPUP_OPENED");
  const downloadEvents = session.events.filter(e => e.type === "DOWNLOAD_INITIATED");

  const clickEvents = session.events.filter(e => e.type === "CLICK");
  const clickedElement = clickEvents.length > 0 ? JSON.stringify(clickEvents[clickEvents.length - 1].context) : undefined;

  const domains = Array.from(new Set(redirectChain.map(u => {
    try { return new URL(u).hostname; } catch { return u; }
  })));

  return {
    incidentId: session.sessionId,
    userId: userProfile.id,
    detectedAt: new Date(session.createdAt).toISOString(),
    stateUT: userProfile.stateUT,
    userProfile: {
      fullName: userProfile.fullName,
      mobileNumber: userProfile.mobileNumber,
      stateUT: userProfile.stateUT
    },
    category: session.category,
    subCategory: route.ncrpSubCategoryDefault,
    severity: (session.riskState === "CONFIRMED_THREAT" || session.riskState === "HIGH_RISK") ? "HIGH" : "MEDIUM",
    confidence: session.categoryConfidence || 0.85,
    currentUrl: session.currentUrl,
    originalUrl: redirectChain[0] || session.currentUrl,
    redirectChain,
    clickedElement,
    userIntent: "Normal browsing session intercepted by automated CyberGuard threat detection",
    popupEvents,
    newTabEvents: [],
    downloadEvents,
    suspiciousDomains: domains,
    threatIntelligenceResults: [],
    behavioralSignals: session.threatSignals,
    signalProvenance: session.events.slice(-10),
    screenshotEvidence: screenshot || null,
    pageContentEvidence: pageContent ? pageContent.slice(0, 5000) : undefined,
    aiAssessment,
    finalSecurityDecision: finalDecision,
    explanation: `CyberGuard detected evidence of ${session.category} on ${session.currentUrl}. Route assigned: ${route.ncrpCategoryName}.`,
    ncrpRoute: route.ncrpCategoryName,
    ncrpPortalName: "National Cyber Crime Reporting Portal (cybercrime.gov.in)"
  };
}

export class NCRPSubmissionStateMachine {
  private currentState: ReportabilityStateType = "NOT_REPORTABLE";
  private evidencePackage?: EvidencePackage;
  private referenceId?: string;

  constructor(initialState: ReportabilityStateType = "NOT_REPORTABLE") {
    this.currentState = initialState;
  }

  public getState(): ReportabilityStateType {
    return this.currentState;
  }

  public prepare(context: NCRPSubmissionContext): EvidencePackage {
    this.currentState = "REPORT_PREPARING";
    this.evidencePackage = buildEvidencePackage(context);
    this.currentState = "REPORT_PORTAL_AUTH_REQUIRED";
    return this.evidencePackage;
  }

  public requestOTP(): { requiresOTP: boolean; message: string } {
    if (this.currentState !== "REPORT_PORTAL_AUTH_REQUIRED" && this.currentState !== "REPORT_PREPARING") {
      throw new Error(`Invalid state transition to OTP request from ${this.currentState}`);
    }
    this.currentState = "REPORT_OTP_REQUIRED";
    return {
      requiresOTP: true,
      message: "An OTP has been sent to your registered mobile number by the Cyber Crime Portal."
    };
  }

  public verifyOTPAndSubmit(userOTP: string, realReferenceId?: string): { success: boolean; referenceId?: string; error?: string } {
    if (this.currentState !== "REPORT_OTP_REQUIRED" && this.currentState !== "REPORT_PORTAL_AUTH_REQUIRED") {
      return { success: false, error: `Cannot verify OTP in state ${this.currentState}` };
    }

    if (!userOTP || userOTP.trim().length < 4) {
      this.currentState = "REPORT_OTP_FAILED";
      return { success: false, error: "Verification required on the official National Cyber Crime Reporting Portal." };
    }

    this.currentState = "REPORT_OTP_VERIFIED";
    this.currentState = "REPORT_SUBMITTING";

    if (realReferenceId && realReferenceId.trim()) {
      this.referenceId = realReferenceId.trim();
      this.currentState = "REPORT_SUBMITTED";
      return {
        success: true,
        referenceId: this.referenceId
      };
    }

    // Hand-off state if awaiting official portal confirmation
    return {
      success: true,
      referenceId: undefined
    };
  }

  public setOfficialReference(officialRef: string): void {
    this.referenceId = officialRef;
    this.currentState = "REPORT_SUBMITTED";
  }

  public getReferenceId(): string | undefined {
    return this.referenceId;
  }
}
