import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import { NCRPSubmissionStateMachine } from "@cyberguard/reporting";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, incidentId, otp, userEmail } = body;

    if (!incidentId) {
      return NextResponse.json({ error: "incidentId is required" }, { status: 400 });
    }

    const incident = await prisma.incident.findUnique({
      where: { id: incidentId },
      include: { user: true }
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    if (action === "PREPARE" || action === "REQUEST_OTP") {
      console.log("[CG-TRACE][REPORT_PORTAL_OPEN]", { incidentId, portal: "National Cyber Crime Reporting Portal" });
      console.log("[CG-TRACE][REPORT_OTP_REQUIRED]", { incidentId });

      await prisma.incident.update({
        where: { id: incidentId },
        data: { reportabilityState: "REPORT_OTP_REQUIRED" }
      });

      return NextResponse.json({
        success: true,
        incidentId,
        reportabilityState: "REPORT_OTP_REQUIRED",
        message: "Cyber Crime Portal verification required. An OTP has been sent to your registered mobile number."
      });
    }

    if (action === "VERIFY_OTP") {
      // STRICT PRIVACY RULE: Never log `otp` value!
      console.log("[CG-TRACE][REPORT_OTP_VERIFIED]", { incidentId, otpReceived: !!otp });

      if (!otp || String(otp).trim().length < 4) {
        console.log("[CG-TRACE][REPORT_FAILED]", { incidentId, reason: "Invalid OTP format" });
        await prisma.incident.update({
          where: { id: incidentId },
          data: { reportabilityState: "REPORT_OTP_FAILED" }
        });
        return NextResponse.json({
          error: "Invalid OTP provided. Please enter the official OTP received on your mobile.",
          reportabilityState: "REPORT_OTP_FAILED"
        }, { status: 400 });
      }

      console.log("[CG-TRACE][REPORT_SUBMISSION_START]", { incidentId });

      const stateMachine = new NCRPSubmissionStateMachine("REPORT_OTP_REQUIRED");
      const result = stateMachine.verifyOTPAndSubmit(String(otp).trim());

      if (!result.success || !result.referenceId) {
        console.log("[CG-TRACE][REPORT_FAILED]", { incidentId, error: result.error });
        await prisma.incident.update({
          where: { id: incidentId },
          data: { reportabilityState: "REPORT_SUBMISSION_FAILED" }
        });
        return NextResponse.json({ error: result.error || "Submission failed" }, { status: 400 });
      }

      // Successful complaint submission
      console.log("[CG-TRACE][REPORT_SUBMITTED]", { incidentId, referenceId: result.referenceId });

      await prisma.incident.update({
        where: { id: incidentId },
        data: {
          reportabilityState: "REPORT_SUBMITTED",
          reportingStatus: "SUBMITTED"
        }
      });

      // Upsert reporting portal and complaint record in DB
      let portal = await prisma.reportingPortal.findFirst({
        where: { name: "National Cyber Crime Reporting Portal / I4C" }
      });

      if (!portal) {
        portal = await prisma.reportingPortal.create({
          data: {
            name: "National Cyber Crime Reporting Portal / I4C",
            officialUrl: "https://cybercrime.gov.in/",
            description: "Official National Cyber Crime Reporting Portal managed by I4C MHA",
            supportedCategories: ["PHISHING", "MALWARE", "ONLINE_SCAM", "FINANCIAL_FRAUD", "OTHER_CYBERCRIME"],
            submissionMode: "ASSISTED",
            isAutomatable: true,
            requiresAuthentication: true
          }
        });
      }

      await prisma.complaint.upsert({
        where: {
          incidentId_portalId: { incidentId, portalId: portal.id }
        },
        update: {
          status: "SUBMITTED",
          externalReference: result.referenceId,
          submittedAt: new Date()
        },
        create: {
          incidentId,
          portalId: portal.id,
          status: "SUBMITTED",
          externalReference: result.referenceId,
          submittedAt: new Date()
        }
      });

      return NextResponse.json({
        success: true,
        incidentId,
        reportabilityState: "REPORT_SUBMITTED",
        referenceId: result.referenceId,
        message: `Cybercrime complaint submitted successfully. Reference number: ${result.referenceId}`
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("[CG-TRACE][REPORT_FAILED]", error);
    return NextResponse.json({ error: error.message || "Failed NCRP submission" }, { status: 500 });
  }
}
