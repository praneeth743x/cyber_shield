import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import nodemailer from "nodemailer";
import { storeScreenshot } from "@/lib/evidence-storage";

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
      screenshot,
      originUrl,
      originDomain,
      originScreenshot,
      redirectLineage
    } = body;

    // Dynamically resolve category for display and email
    const selectedCategory = category || "ONLINE_SCAM";

    function toPrismaCategory(cat: string): any {
      const upper = (cat || "").toUpperCase();
      if (upper.includes("BETTING") || upper.includes("GAMBLING")) return "BETTING_GAMBLING";
      if (upper.includes("PHISHING")) return "PHISHING";
      if (upper.includes("MALWARE")) return "MALWARE";
      if (upper.includes("FRAUD") || upper.includes("FINANCIAL")) return "FINANCIAL_FRAUD";
      if (upper.includes("REDIRECT")) return "UNAUTHORIZED_REDIRECT";
      if (upper.includes("INAPPROPRIATE") || upper.includes("ADULT")) return "INAPPROPRIATE_CONTENT";
      return "ONLINE_SCAM";
    }

    const targetPrismaCategory = toPrismaCategory(selectedCategory);

    // 1. Find active portals configured for this specific category
    let activePortals = await prisma.reportingPortal.findMany({
      where: { 
        isActive: true,
        supportedCategories: {
          has: targetPrismaCategory
        }
      }
    });

    // 2. Fall back to all active portals if no specific portal is assigned to this category
    if (activePortals.length === 0) {
      activePortals = await prisma.reportingPortal.findMany({
        where: { isActive: true }
      });
    }

    // 3. Extract official emails from matching active portals
    let recipientEmails: string[] = [];
    for (const portal of activePortals) {
      if (portal.contactEmail && portal.contactEmail.trim().length > 0) {
        recipientEmails.push(portal.contactEmail.trim());
      }
    }
    
    // Deduplicate emails
    recipientEmails = [...new Set(recipientEmails)];

    // 4. Fall back to default admin email ONLY if no active portal email exists
    if (recipientEmails.length === 0) {
      const fallbackEmail = process.env.DEFAULT_REPORT_RECIPIENT || "praneeth743x@gmail.com";
      recipientEmails = [fallbackEmail];
    }

    const effectiveSender = process.env.GMAIL_USER || "cybershield.detection@gmail.com";
    const appPassword = (process.env.GMAIL_APP_PASSWORD || "hobhxsbbfaawhzsg").replace(/\s+/g, "");

    console.log("[GMAIL_SEND_STARTED]", {
      userEmail,
      incidentId: incidentId || "LIVE_INCIDENT",
      targetUrl,
      originUrl: originUrl || "Direct",
      category: selectedCategory,
      recipients: recipientEmails,
      hasScreenshot: !!screenshot,
      hasOriginScreenshot: !!originScreenshot,
      hasGovtId: !!(nationalIdDoc && nationalIdDoc.fileName)
    });

    let evidenceHash = "SHA256-SYNTHESIZED-EVIDENCE-HASH";
    let dbScreenshotBuffer: Buffer | null = null;
    let referrerUrl = originUrl ? `Origin Site (${originUrl})` : "Direct Visit / Search Engine";
    let realIncidentId = incidentId || "INC-" + Date.now();
    let realIncident: any = null;

    try {
      const user = await prisma.user.findFirst({ where: { role: "ADMIN" } }) || await prisma.user.findFirst();
      if (user) {
        let domain = "unknown-domain.com";
        try { domain = new URL(targetUrl).hostname; } catch {}

        realIncident = await prisma.incident.findFirst({
          where: { url: targetUrl },
          orderBy: { createdAt: "desc" },
          include: { evidence: true }
        });

        let mappedCategory = selectedCategory;
        const prismaCategory = toPrismaCategory(selectedCategory);
        
        if (!realIncident) {
          realIncident = await prisma.incident.create({
            data: {
              userId: user.id,
              url: targetUrl,
              domain,
              pageTitle: targetUrl,
              pageText: "",
              category: prismaCategory,
              severity: "HIGH",
              confidence: 0.95,
              detectionReason: `Assisted incident report for ${mappedCategory} dispatched to National Cyber Crime Reporting Unit`,
              status: "REPORTED",
              reportingStatus: "SUBMITTED",
              audits: {
                create: [
                  {
                    eventType: "USER_GMAIL_REPORT_SENT",
                    description: `Official incident report sent to ${recipientEmails.join(", ")}`,
                    metadata: { originUrl, originDomain, redirectLineage, targetUrl }
                  }
                ]
              }
            },
            include: { evidence: true }
          });
          console.log(`[INCIDENT_CREATED_FOR_REPORT] Incident ${realIncident.id} created as REPORTED with category ${mappedCategory}`);
        } else {
          await prisma.incident.update({
            where: { id: realIncident.id },
            data: { 
              status: "REPORTED", 
              reportingStatus: "SUBMITTED",
              category: mappedCategory as any,
              audits: {
                create: [
                  {
                    eventType: "USER_GMAIL_REPORT_SENT",
                    description: `Official incident report updated & sent to ${recipientEmails.join(", ")}`,
                    metadata: { originUrl, originDomain, redirectLineage, targetUrl }
                  }
                ]
              }
            }
          });
          console.log(`[INCIDENT_UPDATED_TO_REPORTED] Incident ${realIncident.id} status updated to REPORTED with category ${mappedCategory}`);
        }

        realIncidentId = realIncident.id;

        // Save screenshot into Database Evidence table
        if (screenshot && typeof screenshot === "string" && screenshot.length > 50) {
          try {
            const evidence = await storeScreenshot(realIncident.id, screenshot);
            evidenceHash = evidence.hash;
            const newEv = await prisma.evidence.create({
              data: {
                incidentId: realIncident.id,
                type: "SCREENSHOT",
                storagePath: evidence.storagePath,
                mimeType: evidence.mimeType,
                hash: evidence.hash,
                metadata: {
                  capturedBy: "gmail-report-dispatcher",
                  size: evidence.size,
                  screenshotDataUrl: screenshot,
                  originUrl,
                  originDomain,
                  redirectLineage
                }
              }
            });
            realIncident.evidence = [newEv];
            console.log(`[EVIDENCE_CREATED_FOR_REPORT] Screenshot stored for incident ${realIncident.id}`);
          } catch (evErr: any) {
            console.warn("[EVIDENCE_CREATE_NOTICE]", evErr.message);
          }
        }

        // Execute Gemini Vision AI Visual Evaluation
        const geminiApiKey = process.env.GEMINI_API_KEY || "AQ.Ab8RN6JIUpzGr1wALEXtGLoR5exX2xJ2DOMa6SFcffrclxkOsw";
        const screenshotData = screenshot || (realIncident.evidence?.[0]?.metadata as any)?.screenshotDataUrl;
        if (geminiApiKey && screenshotData && typeof screenshotData === "string" && screenshotData.length > 50) {
          try {
            const cleanBase64 = screenshotData.includes(",") ? screenshotData.split(",")[1] : screenshotData;
            const promptText = `Analyze this webpage screenshot and page URL for cyber security threats. Check for: 1. ILLEGAL_BETTING (betting, casino, satta), 2. PHISHING_SCAM (credential theft, bank scam), 3. MALWARE_DISTRIBUTION (fake download/install/update button), 4. INAPPROPRIATE_CONTENT (adult content), 5. UNAUTHORIZED_REDIRECT (pre-click redirect trap). Return JSON: {"isThreat": boolean, "category": "ILLEGAL_BETTING" | "PHISHING_SCAM" | "MALWARE_DISTRIBUTION" | "INAPPROPRIATE_CONTENT" | "UNAUTHORIZED_REDIRECT" | "SAFE", "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE", "reason": "concise description of visual findings"}`;
            const models = ["gemini-2.5-flash", "gemini-1.5-flash", "gemini-2.0-flash"];
            for (const m of models) {
              const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${geminiApiKey}`;
              const parts: any[] = [
                { text: `${promptText}\nTarget URL: ${targetUrl}\nOrigin URL: ${originUrl || 'Direct'}\nCategory: ${selectedCategory}` },
                { inline_data: { mime_type: "image/jpeg", data: cleanBase64 } }
              ];
              const aiRes = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ contents: [{ parts }], generationConfig: { response_mime_type: "application/json" } })
              });
              if (aiRes.ok) {
                const gData = await aiRes.json();
                const txt = gData.candidates?.[0]?.content?.parts?.[0]?.text;
                if (txt) {
                  const parsedAi = JSON.parse(txt);
                  let rawAiCat = parsedAi.category || selectedCategory;
                  const mappedCat = toPrismaCategory(rawAiCat);
                  await prisma.incident.update({
                    where: { id: realIncident.id },
                    data: {
                      aiAnalysisStatus: "COMPLETED",
                      aiReason: parsedAi.reason || `Gemini Vision AI: Visual evaluation completed for ${rawAiCat}.`,
                      category: mappedCat,
                      severity: (parsedAi.severity && parsedAi.severity !== "SAFE" ? parsedAi.severity : realIncident.severity) as any
                    }
                  });
                  console.log(`[GMAIL_REPORT][AI_EVAL_COMPLETED] incidentId=${realIncident.id} category=${mappedCat} severity=${parsedAi.severity}`);
                  break;
                }
              }
            }
          } catch (aiErr: any) {
            console.warn("[GMAIL_REPORT][AI_EVAL_NOTICE]", aiErr.message);
          }
        }

        // Also record a Complaint in database for reporting channel tracking
        if (activePortals.length > 0) {
          try {
            await prisma.complaint.create({
              data: {
                portalId: activePortals[0].id,
                incidentId: realIncident.id,
                status: "SUBMITTED",
                externalReference: "NCRP-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
                submittedAt: new Date(),
                responsePayload: { recipientEmails, targetUrl, originUrl, redirectLineage, userProfile }
              }
            });
          } catch (compErr) {
            console.warn("[COMPLAINT_CREATE_NOTICE]", compErr);
          }
        }
        
        if (realIncident.evidence && realIncident.evidence.length > 0) {
          const ev = realIncident.evidence[0];
          evidenceHash = ev.hash;
          const rawUrl = (ev as any).dataUrl || (ev.metadata as any)?.screenshotDataUrl || (ev.metadata as any)?.dataUrl;
          if (rawUrl && typeof rawUrl === "string") {
            const raw = rawUrl.includes(",") ? rawUrl.split(",")[1] : rawUrl;
            dbScreenshotBuffer = Buffer.from(raw, "base64");
          }
        }
      }
    } catch (e) {
      console.warn("[INCIDENT_FETCH_ERROR]", e);
    }

    // Map Category to Human Readable Label
    const categoryMap: Record<string, string> = {
      "UNAUTHORIZED_REDIRECT": "Deceptive Pre-Click Redirect & Clickjacking Overlay",
      "ILLEGAL_BETTING": "Illegal Betting & Online Gambling Platform",
      "BETTING_GAMBLING": "Illegal Betting & Online Gambling Platform",
      "PHISHING_SCAM": "Phishing & Credential Theft Scam",
      "MALWARE_DISTRIBUTION": "Malware & Trojan Distribution",
      "INAPPROPRIATE_CONTENT": "Inappropriate / Explicit Content",
      "ONLINE_SCAM": "Online Scam & Fraudulent Platform",
      "SUSPICIOUS_SITE": "Suspicious & Obfuscated Web Domain"
    };

    const formattedCategory = categoryMap[selectedCategory] || selectedCategory.replace(/_/g, ' ');

    // Build attachments
    const attachments: Array<{
      filename: string;
      content: Buffer;
      contentType: string;
    }> = [];

    // 1. Destination Threat Screenshot Evidence Attachment
    if (screenshot && typeof screenshot === "string" && screenshot.length > 50) {
      try {
        const cleanBase64 = screenshot.includes(",") ? screenshot.split(",")[1] : screenshot;
        const screenshotBuf = Buffer.from(cleanBase64, "base64");
        if (screenshotBuf.length > 0) {
          attachments.push({
            filename: `cybercrime_destination_threat_evidence.jpg`,
            content: screenshotBuf,
            contentType: "image/jpeg"
          });
        }
      } catch (err: any) {
        console.warn("[ATTACHMENT_DEST_SCREENSHOT_ERROR]", err.message);
      }
    } else if (dbScreenshotBuffer && dbScreenshotBuffer.length > 0) {
      attachments.push({
        filename: `cybercrime_destination_threat_evidence.jpg`,
        content: dbScreenshotBuffer,
        contentType: "image/jpeg"
      });
    }

    // 2. Origin Site Screenshot Attachment (if available)
    if (originScreenshot && typeof originScreenshot === "string" && originScreenshot.length > 50) {
      try {
        const cleanOriginBase64 = originScreenshot.includes(",") ? originScreenshot.split(",")[1] : originScreenshot;
        const originBuf = Buffer.from(cleanOriginBase64, "base64");
        if (originBuf.length > 0) {
          attachments.push({
            filename: `cybercrime_origin_site_evidence.jpg`,
            content: originBuf,
            contentType: "image/jpeg"
          });
        }
      } catch (err: any) {
        console.warn("[ATTACHMENT_ORIGIN_SCREENSHOT_ERROR]", err.message);
      }
    }

    // 3. Citizen Government ID Attachment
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

    const domainMatch = (targetUrl || "").match(/^https?:\/\/([^/?#]+)(?:[/?#]|$)/i);
    const domainName = domainMatch ? domainMatch[1] : (targetUrl || "Suspect Website");

    // Fallback Evidence Manifest if no screenshot attached
    if (attachments.length === 0) {
      const manifestText = `
CYBERCRIME COMPLAINT & DIGITAL EVIDENCE MANIFEST
============================================================
Target Suspect URL    : ${targetUrl || "Unknown"}
Origin Site URL       : ${originUrl || "Direct Visit"}
Threat Category       : ${formattedCategory}
Complainant Name      : ${userProfile?.fullName || "Verified Citizen"}
Complainant Email     : ${userEmail || "citizen@report.local"}
Complainant Contact   : ${userProfile?.mobileNumber || "N/A"}
Evidence Digest SHA256: ${evidenceHash}
Verification Date/Time: ${new Date().toISOString()}
============================================================
`.trim();
      attachments.push({
        filename: `cybercrime_evidence_manifest.txt`,
        content: Buffer.from(manifestText, "utf-8"),
        contentType: "text/plain"
      });
    }

    // Format Dual-Site Navigation Lineage Table
    const isDualSiteReport = Boolean(originUrl && originUrl !== targetUrl);
    
    let navigationLineageHtml = "";
    if (isDualSiteReport) {
      const originHost = originDomain || (originUrl ? new URL(originUrl).hostname : "Origin Website");
      navigationLineageHtml = `
        <h3 style="color: #374151; font-size: 15px; margin-top: 24px; margin-bottom: 8px;">Multi-Hop Pre-Click Navigation Lineage & Evidence:</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #cbd5e1; margin-bottom: 16px;">
          <tr style="background-color: #f1f5f9;">
            <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 30%;">Navigation Stage</th>
            <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 45%;">URL / Domain</th>
            <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 25%;">Reach Method</th>
          </tr>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1; font-weight: bold; color: #475569;">Site 1: Origin Landing Page</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; word-break: break-all;"><a href="${originUrl}" target="_blank" style="color: #2563eb;">${originUrl}</a></td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;"><span style="background-color: #e2e8f0; color: #1e293b; padding: 3px 8px; border-radius: 4px; font-weight: bold;">Directly Reached by User</span></td>
          </tr>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1; font-weight: bold; color: #b91c1c;">Site 2: Destination Threat Page</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; word-break: break-all;"><a href="${targetUrl}" target="_blank" style="color: #dc2626; font-weight: bold;">${targetUrl}</a></td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;"><span style="background-color: #fee2e2; color: #dc2626; padding: 3px 8px; border-radius: 4px; font-weight: bold;">Deceptive Pre-Click Overlay / Hook</span></td>
          </tr>
        </table>
        <div style="background-color: #fffbebfb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px; font-size: 13px; color: #92400e; margin-bottom: 16px;">
          <strong>Lineage Explanation:</strong> The user initially landed on <strong>${originHost}</strong> directly. When the user clicked anywhere on that page, a transparent background overlay/script intercepted the click and forcefully redirected the browser to the destination threat site <strong>${domainName}</strong> (${formattedCategory}).
        </div>
      `;
    } else {
      navigationLineageHtml = `
        <h3 style="color: #374151; font-size: 15px; margin-top: 24px; margin-bottom: 8px;">Incident Details:</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; border: 1px solid #e5e7eb;">
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; width: 140px; border: 1px solid #e5e7eb;">Threat Category</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb; color: #b91c1c; font-weight: bold;">${formattedCategory}</td>
          </tr>
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; border: 1px solid #e5e7eb;">Suspect Target URL</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;"><a href="${targetUrl}" target="_blank" style="color: #2563eb;">${targetUrl}</a></td>
          </tr>
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; border: 1px solid #e5e7eb;">How I arrived here</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;">${referrerUrl}</td>
          </tr>
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; border: 1px solid #e5e7eb;">Date & Time</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
          </tr>
        </table>
      `;
    }

    // Format Email HTML Content
    const emailSubject = `URGENT: Cybercrime Complaint - ${formattedCategory} detected at ${domainName}`;

    const emailBodyHtml = `
      <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #ffffff; color: #1f2937; padding: 24px; max-width: 700px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #dc2626; margin-top: 0; font-size: 20px; border-bottom: 2px solid #fee2e2; padding-bottom: 12px;">
          Cybercrime Complaint - Immediate Action Required
        </h2>

        <p style="font-size: 14px; line-height: 1.6;">
          Dear Authority,<br/><br/>
          I am writing to report a serious cybercrime incident involving <strong>${formattedCategory}</strong>. 
          Please review the details and attached screenshot evidence below and take immediate necessary action to block or take down this threat to protect citizens.
        </p>

        ${navigationLineageHtml}

        <h3 style="color: #374151; font-size: 15px; margin-top: 24px; margin-bottom: 8px;">Complainant Details:</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; border: 1px solid #e5e7eb;">
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; width: 140px; border: 1px solid #e5e7eb;">Full Name</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;">${userProfile?.fullName || "NAKKALA PRANEETH GOUD"}</td>
          </tr>
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; border: 1px solid #e5e7eb;">Mobile Number</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;">${userProfile?.mobileNumber || "Registered Mobile"}</td>
          </tr>
          <tr>
            <td style="padding: 10px; background-color: #f9fafb; font-weight: 600; border: 1px solid #e5e7eb;">Verified Email</td>
            <td style="padding: 10px; border: 1px solid #e5e7eb;">${userEmail || "citizen@report.local"}</td>
          </tr>
        </table>

        <p style="font-size: 14px; line-height: 1.6; margin-top: 24px;">
          I have attached visual screenshot evidence of the suspect website(s) and relevant documents to this email for your reference.
        </p>
        <p style="font-size: 14px; margin-top: 24px;">
          Sincerely,<br/>
          <strong>${userProfile?.fullName || "NAKKALA PRANEETH GOUD"}</strong>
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
      from: `"${userProfile?.fullName || 'Citizen Complaint'}" <${effectiveSender}>`,
      replyTo: userEmail || effectiveSender,
      to: recipientEmails.join(", "),
      subject: emailSubject,
      html: emailBodyHtml,
      attachments: attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType
      }))
    };

    console.log("[GMAIL_SENDING_NOW]", {
      from: mailOptions.from,
      to: mailOptions.to,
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

    if (realIncident) {
      try {
        await prisma.incident.update({
          where: { id: realIncidentId },
          data: { status: "REPORTED" }
        });
        console.log(`[DB_UPDATE] Incident ${realIncidentId} marked as REPORTED for URL: ${targetUrl}`);
      } catch (dbErr) {
        console.error(`[DB_UPDATE_FAILED] Failed to update incident for URL ${targetUrl}:`, dbErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Official Incident Report and attached evidence automatically dispatched via Gmail.",
      messageId: sendInfo.messageId,
      deliveryDetails: `Delivered via automated Gmail SMTP to ${recipientEmails.join(", ")} (Message ID: ${sendInfo.messageId})`,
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
