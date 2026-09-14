import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import { evaluateReportability, buildEvidencePackage } from "@cyberguard/reporting";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { incidentId, userEmail } = body;

    if (!incidentId) {
      return NextResponse.json({ error: "Missing incidentId" }, { status: 400 });
    }

    const incident = await prisma.incident.findUnique({
      where: { id: incidentId },
      include: { signals: true, user: true }
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    const userProfile = {
      fullName: incident.user?.name || "CyberGuard User",
      mobileNumber: incident.user?.mobileNumber || "",
      stateUT: incident.user?.stateUT || "",
      email: incident.user?.email || userEmail || "",
      isOnboarded: incident.user?.isOnboarded || false
    };

    const mockSession: any = {
      sessionId: incident.id,
      tabId: 0,
      currentDocumentId: "doc_main",
      currentUrl: incident.url,
      events: [],
      documents: [{ documentId: "doc_main", tabId: 0, frameId: 0, url: incident.url, loadedAt: Date.now(), pageText: incident.pageText, pageTitle: incident.pageTitle }],
      threatSignals: incident.signals.map(s => ({ signalId: s.id, type: s.name, source: "DETECTOR", timestamp: Date.now(), confidence: 0.9, evidence: s.value, sessionId: incident.id, documentId: "doc_main", description: s.value })),
      riskState: incident.severity === "HIGH" || incident.severity === "CRITICAL" ? "HIGH_RISK" : (incident.severity === "MEDIUM" ? "SUSPICIOUS" : "SAFE"),
      riskScore: incident.confidence,
      category: incident.category,
      categoryConfidence: incident.confidence,
      classification: incident.category,
      createdAt: incident.createdAt.getTime(),
      lastUpdatedAt: incident.updatedAt.getTime()
    };

    const evaluation = evaluateReportability({
      session: mockSession,
      category: incident.category,
      categoryConfidence: incident.confidence,
      securityDecision: mockSession.riskState,
      threatSignals: mockSession.threatSignals
    });

    console.log("[CG-TRACE][REPORTABILITY_EVALUATED]", {
      incidentId,
      state: evaluation.state,
      isReportable: evaluation.isReportable,
      ncrpRoute: evaluation.ncrpRoute.ncrpCategoryName
    });

    let evidencePkg = null;
    if (evaluation.isReportable) {
      evidencePkg = buildEvidencePackage({
        session: mockSession,
        userProfile,
        pageContent: incident.pageText,
        finalDecision: evaluation.reason
      });
      console.log("[CG-TRACE][REPORT_PREPARED]", { incidentId, ncrpRoute: evidencePkg.ncrpRoute });
    }

    // Save reportability decision in DB
    await prisma.incident.update({
      where: { id: incidentId },
      data: {
        reportabilityState: evaluation.state as any,
        evidencePackage: evidencePkg ? (evidencePkg as any) : undefined,
        ncrpRoute: evaluation.ncrpRoute.ncrpCategoryName
      }
    });

    return NextResponse.json({
      success: true,
      incidentId,
      reportabilityState: evaluation.state,
      isReportable: evaluation.isReportable,
      ncrpRoute: evaluation.ncrpRoute,
      reason: evaluation.reason,
      evidencePackage: evidencePkg
    });
  } catch (error: any) {
    console.error("[CG-TRACE][REPORTABILITY_ERROR]", error);
    return NextResponse.json({ error: error.message || "Failed reportability evaluation" }, { status: 500 });
  }
}
