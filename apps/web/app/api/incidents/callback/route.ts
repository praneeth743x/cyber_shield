import { NextRequest, NextResponse } from "next/server";
import { prisma, Category, Severity, ComplaintStatus } from "@cyberguard/database";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("x-cyberguard-secret");
    if (process.env.CYBERGUARD_CALLBACK_SECRET && authHeader !== process.env.CYBERGUARD_CALLBACK_SECRET) {
      return NextResponse.json({ error: "Unauthorized callback" }, { status: 401 });
    }

    const body = await req.json();
    console.log("==========================================");
    console.log("n8n CALLBACK PAYLOAD RECEIVED:");
    console.log(JSON.stringify(body, null, 2));
    console.log("==========================================");
    
    const { 
      incidentId, workflowStatus, category, severity, confidence, 
      reportingChannel, submissionMode, complaintStatus, 
      externalReference, aiAnalysisStatus, errors 
    } = body;

    if (!incidentId) {
      return NextResponse.json({ error: "Missing incidentId" }, { status: 400 });
    }

    // Idempotency Check
    const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    if (incident.aiAnalysisStatus === "COMPLETED" && workflowStatus === "COMPLETED") {
      return NextResponse.json({ message: "Incident already processed" }, { status: 200 });
    }

    // 1. Update Incident
    await prisma.incident.update({
      where: { id: incidentId },
      data: {
        category: category as Category || incident.category,
        severity: severity as Severity || incident.severity,
        confidence: confidence || incident.confidence,
        aiAnalysisStatus: aiAnalysisStatus || workflowStatus,
        status: workflowStatus === "FAILED" ? "FAILED" : (workflowStatus === "COMPLETED" ? "REPORTED" : "ANALYZED"),
        reportingStatus: submissionMode === "ASSISTED" ? "ASSISTED" : (complaintStatus || "PENDING"),
        audits: {
          create: [{
            eventType: `N8N_WORKFLOW_${workflowStatus}`,
            description: `n8n workflow state updated to ${workflowStatus}. Errors: ${errors || 'None'}`
          }]
        }
      }
    });

    // 2. Upsert Portal and Complaint if workflow is complete
    if (workflowStatus === "COMPLETED" && reportingChannel) {
      let portal = await prisma.reportingPortal.findFirst({
        where: { name: reportingChannel.name }
      });

      if (!portal) {
        portal = await prisma.reportingPortal.create({
          data: {
            name: reportingChannel.name,
            officialUrl: reportingChannel.officialUrl || "",
            description: "Registered by n8n Callback",
            supportedCategories: [category as Category || "OTHER_CYBERCRIME"],
            submissionMode: submissionMode || "MANUAL",
            isAutomatable: submissionMode === "ASSISTED"
          }
        });
      }

      // Upsert Complaint (idempotent)
      await prisma.complaint.upsert({
        where: {
          incidentId_portalId: { incidentId, portalId: portal.id }
        },
        update: {
          status: (complaintStatus as ComplaintStatus) || "PENDING",
          externalReference: externalReference || null,
          responsePayload: body
        },
        create: {
          incidentId,
          portalId: portal.id,
          status: (complaintStatus as ComplaintStatus) || "PENDING",
          externalReference: externalReference || `CG-N8N-${Date.now()}`,
          submittedAt: new Date(),
          responsePayload: body
        }
      });
    }

    return NextResponse.json({ success: true, incidentId, workflowStatus });
  } catch (error: any) {
    console.error("Error in n8n callback:", error);
    return NextResponse.json({ error: error.message || "Failed callback" }, { status: 500 });
  }
}
