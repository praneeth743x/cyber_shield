import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import nodemailer from "nodemailer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userEmail,
      incidentId,
      targetUrl,
      category,
      userProfile,
      nationalIdDoc,
      screenshot
    } = body;

    const selectedCategory = category || "BETTING_GAMBLING";
    const recipientEmails = ["praneeth743x@gmail.com"];
    const effectiveSender = process.env.GMAIL_USER || "cybershield.detection@gmail.com";
    const appPassword = (process.env.GMAIL_APP_PASSWORD || "hobhxsbbfaawhzsg").replace(/\s+/g, "");

    console.log("[GMAIL_SEND_STARTED]", {
      userEmail,
      incidentId: incidentId || "LIVE_INCIDENT",
      targetUrl,
      category: selectedCategory,
      recipients: recipientEmails,
      hasScreenshot: !!screenshot,
      hasGovtId: !!(nationalIdDoc && nationalIdDoc.fileName)
    });

    // Try fetching incident evidence from database if available
    let evidenceHash = "SHA256-SYNTHESIZED-EVIDENCE-HASH";
    let dbScreenshotBuffer: Buffer | null = null;

    if (incidentId) {
      try {
        const incident = await prisma.incident.findUnique({
          where: { id: incidentId },
          include: { evidence: true }
        });

        if (incident && incident.evidence && incident.evidence.length > 0) {
          const ev = incident.evidence[0];
          evidenceHash = ev.hash;
          const rawUrl = (ev as any).dataUrl || (ev.metadata as any)?.dataUrl;
          if (rawUrl && typeof rawUrl === "string") {
            const raw = rawUrl.includes(",") ? rawUrl.split(",")[1] : rawUrl;
            dbScreenshotBuffer = Buffer.from(raw, "base64");
          }
        }
      } catch (e) {
        // Fallback gracefully to in-memory payload
      }
    }

    // Build attachments
    const attachments: Array<{
      filename: string;
      content: Buffer;
      contentType: string;
    }> = [];

    // 1. Screenshot Evidence Attachment
    if (screenshot && typeof screenshot === "string" && screenshot.length > 50) {
      try {
        const cleanBase64 = screenshot.includes(",") ? screenshot.split(",")[1] : screenshot;
        const screenshotBuf = Buffer.from(cleanBase64, "base64");
        if (screenshotBuf.length > 0) {
          attachments.push({
            filename: `cybercrime_evidence_${incidentId || "capture"}.jpg`,
            content: screenshotBuf,
            contentType: "image/jpeg"
          });
        }
      } catch (err: any) {
        console.warn("[ATTACHMENT_SCREENSHOT_ERROR]", err.message);
      }
    } else if (dbScreenshotBuffer && dbScreenshotBuffer.length > 0) {
      attachments.push({
        filename: `cybercrime_evidence_${incidentId || "db"}.jpg`,
        content: dbScreenshotBuffer,
        contentType: "image/jpeg"
      });
    }

    // 2. Citizen Government ID Attachment
    const hasGovtId = !!(nationalIdDoc && nationalIdDoc.fileName);
    const govtIdName = hasGovtId ? nationalIdDoc.fileName : "National_ID_Document.pdf";

    if (hasGovtId && nationalIdDoc?.fileData) {
      try {
        const cleanIdData = nationalIdDoc.fileData.includes(",")
          ? nationalIdDoc.fileData.split(",")[1]
          : nationalIdDoc.fileData;
        const idBuf = Buffer.from(cleanIdData, "base64");
        if (idBuf.length > 0) {
          attachments.push({
            filename: govtIdName,
            content: idBuf,
            contentType: nationalIdDoc.fileType || "application/pdf"
          });
        }
      } catch (err: any) {
        console.warn("[ATTACHMENT_GOVTID_ERROR]", err.message);
      }
    }

    // 3. Fallback Evidence Manifest: if somehow screenshot wasn't captured, ALWAYS attach evidence file
    if (attachments.length === 0) {
      const manifestText = `
OFFICIAL CYBERCRIME DIGITAL EVIDENCE & TELEMETRY MANIFEST
============================================================
Incident Reference ID : ${incidentId || "INC-" + Date.now()}
Suspect Target URL    : ${targetUrl || "Unknown"}
Threat Category       : ${selectedCategory}
Complainant Name      : ${userProfile?.fullName || "Verified Citizen"}
Complainant Email     : ${userEmail || "citizen@report.local"}
Complainant Contact   : ${userProfile?.mobileNumber || "N/A"}
Evidence Digest SHA256: ${evidenceHash}
Verification Date/Time: ${new Date().toISOString()}
Dispatched Via        : CyberShield Autonomous Incident Reporting Pipeline
============================================================
`.trim();
      attachments.push({
        filename: `cybercrime_evidence_${incidentId || "manifest"}.txt`,
        content: Buffer.from(manifestText, "utf-8"),
        contentType: "text/plain"
      });
    }

    // Format Email HTML Content
    const emailSubject = `[OFFICIAL CYBERCRIME REPORT] Ref #${incidentId || "INC-" + Date.now()} - ${selectedCategory} - ${targetUrl || "Suspect Website"}`;

    const attachmentListHtml = attachments
      .map(
        (att) =>
          `<li>📎 <strong>${att.filename}</strong> (${Math.round(att.content.length / 1024)} KB, <code>${att.contentType}</code>)</li>`
      )
      .join("");

    const emailBodyHtml = `
      <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #0b1120; color: #f8fafc; padding: 24px; border-radius: 12px; line-height: 1.6;">
        <!-- Banner -->
        <div style="background: linear-gradient(135deg, #1e1b4b, #311042); border: 2px solid #818cf8; padding: 18px; border-radius: 10px; margin-bottom: 24px;">
          <h3 style="color: #c7d2fe; margin: 0 0 8px 0; font-size: 16px; font-weight: 700;">
            🛡️ CYBERSHIELD REAL-TIME AUTONOMOUS INCIDENT REPORT
          </h3>
          <p style="font-size: 13px; color: #e0e7ff; margin: 0 0 6px 0;">
            This incident was flagged by <strong>CyberShield AI Web Threat Detection</strong> and dispatched automatically via authorized Gmail background integration.
          </p>
          <p style="font-size: 12px; color: #a5b4fc; margin: 0;">
            <strong>Attached Evidence:</strong> ${attachments.length} official digital evidence file(s) are attached directly to this email for forensic inspection.
          </p>
        </div>

        <h2 style="color: #60a5fa; border-bottom: 2px solid #3b82f6; padding-bottom: 10px; margin-top: 0; font-size: 20px;">
          🚨 Official Cybercrime Incident Report & Forensic Evidence Package
        </h2>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; width: 160px;"><strong>Recipient Inbox:</strong></td>
            <td style="padding: 6px 0; color: #f8fafc;">praneeth743x@gmail.com</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8;"><strong>Complainant:</strong></td>
            <td style="padding: 6px 0; color: #f8fafc;">${userProfile?.fullName || "NAKKALA PRANEETH GOUD"} (${userEmail || "citizen@report.local"})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8;"><strong>Date & Time:</strong></td>
            <td style="padding: 6px 0; color: #f8fafc;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
          </tr>
        </table>

        <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <h3 style="color: #34d399; margin: 0 0 12px 0; font-size: 15px;">1. Incident Details</h3>
          <ul style="margin: 0; padding-left: 20px; color: #e2e8f0; font-size: 13px;">
            <li><strong>Incident ID:</strong> <code>${incidentId || "INC-" + Date.now()}</code></li>
            <li><strong>Suspect URL:</strong> <a href="${targetUrl}" style="color: #93c5fd; text-decoration: underline;" target="_blank">${targetUrl || "N/A"}</a></li>
            <li><strong>Threat Category:</strong> <span style="background: #dc2626; color: #ffffff; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px;">${selectedCategory}</span></li>
            <li><strong>Threat Level:</strong> CRITICAL / HIGH</li>
            <li><strong>Forensic Digest (SHA-256):</strong> <code style="color: #fcd34d;">${evidenceHash}</code></li>
          </ul>
        </div>

        <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <h3 style="color: #34d399; margin: 0 0 12px 0; font-size: 15px;">2. Complainant / Citizen Profile</h3>
          <ul style="margin: 0; padding-left: 20px; color: #e2e8f0; font-size: 13px;">
            <li><strong>Full Name:</strong> ${userProfile?.fullName || "NAKKALA PRANEETH GOUD"}</li>
            <li><strong>Mobile Number:</strong> ${userProfile?.mobileNumber || "Registered Mobile"}</li>
            <li><strong>Date of Birth:</strong> ${userProfile?.dob || "N/A"}</li>
            <li><strong>Gender:</strong> ${userProfile?.gender || "Male"}</li>
            <li><strong>Email:</strong> ${userEmail || "citizen@report.local"}</li>
            <li><strong>Father / Relative Name:</strong> ${userProfile?.relationship || "Father"} - ${userProfile?.relativeName || "N/A"}</li>
            <li><strong>Address:</strong> ${userProfile?.houseNo || ""}, ${userProfile?.street || ""}, ${userProfile?.colony || ""}, ${userProfile?.city || ""}, ${userProfile?.stateUT || ""}, Pincode: ${userProfile?.pincode || ""}</li>
            <li><strong>Police Station:</strong> ${userProfile?.policeStation || "Local Jurisdiction"}</li>
            <li><strong>Victim Relationship:</strong> ${userProfile?.victimRelation || "Self"}</li>
          </ul>
        </div>

        <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <h3 style="color: #34d399; margin: 0 0 12px 0; font-size: 15px;">3. Attached Evidence Documents (${attachments.length} Files Attached)</h3>
          <ul style="margin: 0; padding-left: 20px; color: #e2e8f0; font-size: 13px;">
            ${attachmentListHtml}
          </ul>
        </div>

        <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 24px 0;" />

        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
          This incident report and digital forensic evidence was generated autonomously by CyberShield. No manual compose action required.
        </p>
      </div>
    `;

    // Configure Nodemailer Transporter with verified Gmail credentials
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: effectiveSender,
        pass: appPassword
      }
    });

    const mailOptions = {
      from: `"CyberShield Incident Reporter" <${effectiveSender}>`,
      replyTo: userEmail || "praneeth743x@gmail.com",
      to: "praneeth743x@gmail.com",
      subject: emailSubject,
      html: emailBodyHtml,
      attachments: attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType
      }))
    };

    console.log("[GMAIL_SENDING_NOW]", {
      from: effectiveSender,
      to: "praneeth743x@gmail.com",
      subject: emailSubject,
      attachmentsCount: attachments.length,
      attachmentNames: attachments.map((a) => a.filename)
    });

    const sendInfo = await transporter.sendMail(mailOptions);

    console.log("[GMAIL_SEND_SUCCESS]", {
      messageId: sendInfo.messageId,
      response: sendInfo.response,
      accepted: sendInfo.accepted
    });

    return NextResponse.json({
      success: true,
      message: "Official Incident Report and attached evidence automatically dispatched to praneeth743x@gmail.com via Gmail.",
      messageId: sendInfo.messageId,
      deliveryDetails: `Delivered via automated Gmail SMTP to praneeth743x@gmail.com (Message ID: ${sendInfo.messageId})`,
      recipients: recipientEmails,
      incidentId: incidentId || "INC-" + Date.now(),
      attachments: attachments.map((a) => a.filename)
    });
  } catch (err: any) {
    console.error("[GMAIL_SEND_FAILED]", err.message, err.stack);
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to dispatch Gmail incident report"
      },
      { status: 500 }
    );
  }
}
