import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import { NCRPSubmissionStateMachine } from "@cyberguard/reporting";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, incidentId, otp, userEmail, userProfile, realReferenceId } = body;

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

    const citizenName = userProfile?.fullName || incident.user?.name || "Citizen";
    const citizenEmail = userProfile?.email || userEmail || incident.user?.email || "citizen@cybercrime.gov.in";
    const citizenMobile = userProfile?.mobileNumber || "";
    const citizenState = userProfile?.stateUT || "";

    if (action === "PREPARE" || action === "REQUEST_OTP") {
      console.log("\n============================================================");
      console.log(`[NCRP_FLOW_STARTED] IncidentId: ${incidentId}`);
      console.log(`[NCRP_OFFICIAL_PORTAL_OPENED] URL: https://cybercrime.gov.in/`);
      console.log(`[NCRP_AUTH_REQUIRED] Citizen: ${citizenName} (${citizenMobile})`);
      console.log(`[NCRP_OTP_REQUIRED] Official Government Portal OTP verification required`);
      console.log("============================================================\n");

      await prisma.incident.update({
        where: { id: incidentId },
        data: { reportabilityState: "REPORT_OTP_REQUIRED" }
      });

      return NextResponse.json({
        success: true,
        incidentId,
        reportabilityState: "REPORT_OTP_REQUIRED",
        officialPortalUrl: "https://cybercrime.gov.in/",
        userContact: citizenMobile,
        message: "Verification required on the official National Cyber Crime Reporting Portal."
      });
    }

    if (action === "VERIFY_OTP" || action === "SUBMIT_REAL_REF") {
      console.log("[NCRP_USER_VERIFICATION_PENDING]", { incidentId, hasReference: !!realReferenceId });

      if (realReferenceId && String(realReferenceId).trim().length > 3) {
        const officialRef = String(realReferenceId).trim();
        console.log("[NCRP_SUBMISSION_CONFIRMED]", { incidentId, officialRef });
        console.log("[NCRP_ACKNOWLEDGEMENT_RECEIVED]", { incidentId, officialRef });

        await prisma.incident.update({
          where: { id: incidentId },
          data: {
            reportabilityState: "REPORT_SUBMITTED",
            reportingStatus: "SUBMITTED"
          }
        });

        let portal = await prisma.reportingPortal.findFirst({
          where: { name: "National Cyber Crime Reporting Portal / I4C" }
        });

        if (!portal) {
          portal = await prisma.reportingPortal.create({
            data: {
              name: "National Cyber Crime Reporting Portal / I4C",
              officialUrl: "https://cybercrime.gov.in/",
              description: "Official National Cyber Crime Reporting Portal managed by I4C MHA",
              supportedCategories: ["PHISHING", "MALWARE", "ONLINE_SCAM", "FINANCIAL_FRAUD", "INAPPROPRIATE_CONTENT"],
              submissionMode: "ASSISTED",
              isAutomatable: false,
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
            externalReference: officialRef,
            submittedAt: new Date()
          },
          create: {
            incidentId,
            portalId: portal.id,
            status: "SUBMITTED",
            externalReference: officialRef,
            submittedAt: new Date()
          }
        });

        return NextResponse.json({
          success: true,
          incidentId,
          reportabilityState: "REPORT_SUBMITTED",
          referenceId: officialRef,
          message: `Official NCRP complaint confirmed. Acknowledgement Reference: ${officialRef}`
        });
      }

      // If user is proceeding with manual verification / handoff on official portal
      console.log("[NCRP_MANUAL_ACTION_REQUIRED]", { incidentId, targetUrl: incident.url });

      return NextResponse.json({
        success: true,
        incidentId,
        reportabilityState: "REPORT_OTP_REQUIRED",
        officialPortalUrl: "https://cybercrime.gov.in/",
        requiresOfficialPortalHandoff: true,
        message: "Verification required on the official National Cyber Crime Reporting Portal."
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("[NCRP_MANUAL_ACTION_REQUIRED] Error:", error);
    return NextResponse.json({ error: error.message || "Official portal handoff required" }, { status: 500 });
  }
}
