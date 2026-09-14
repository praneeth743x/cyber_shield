import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import { generateSignals } from "@cyberguard/detection";
import { incidentInput } from "@cyberguard/shared";
import { storeScreenshot } from "@/lib/evidence-storage";

export async function GET() {
  try {
    const incidents = await prisma.incident.findMany({
      take: 100,
      orderBy: { detectedAt: "desc" },
      include: {
        complaints: { include: { portal: true } },
        evidence: true,
        signals: true,
        audits: true
      }
    });
    return NextResponse.json(incidents);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch incidents" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = incidentInput.safeParse(rawBody);

    if (!parsed.success) {
      console.error("[CG-TRACE][ERROR] Zod validation failed:", parsed.error.toString());
      return NextResponse.json({ error: "Invalid incident payload parameters" }, { status: 400 });
    }

    const body = parsed.data;
    const session = body.session;

    if (!session || !session.currentUrl) {
       console.error("[CG-TRACE][ERROR] Invalid session payload. Session object:", JSON.stringify(session));
       return NextResponse.json({ error: "Invalid session payload" }, { status: 400 });
    }

    // 2. Fetch User account
    const user = await prisma.user.findFirst({
      where: { role: "ADMIN" }
    }) || await prisma.user.findFirst();

    if (!user) {
      return NextResponse.json(
        { error: "No user initialized in database. Please run npm run db:seed first." },
        { status: 503 }
      );
    }

    const domain = new URL(session.currentUrl).hostname;
    
    // Attempt to calculate time if session is passed
    let t = "?";
    if (session.createdAt) {
      t = String(Date.now() - session.createdAt);
    }

    console.log(`[CG-TRACE][API_START] tab=${session.tabId} t=${t}ms url=${session.currentUrl} domain=${domain}`);
    console.log(`[CG-TRACE][RULE_START] tab=${session.tabId} t=${t}ms`);

    // External Threat Intelligence (Placeholder)
    // The architecture requires an external threat intelligence provider.
    // Currently, this is not implemented, so we explicitly log this and return UNKNOWN.
    console.log(`[CG-TRACE][EXTERNAL_INTELLIGENCE] URL=${session.currentUrl} Status=NOT_IMPLEMENTED Provider=None Result=UNKNOWN`);
    
    // 4. Initial Signal Generation Engine (Timeline Analysis)
    const detectionResult = generateSignals(session);
    
    // Phase 5: Merge Fast Path (Service Worker) signals with backend signals
    if (session.threatSignals && Array.isArray(session.threatSignals)) {
      detectionResult.signals = [...detectionResult.signals, ...session.threatSignals];
      if (session.riskState === "HIGH_RISK" || session.riskState === "CONFIRMED_THREAT") {
         detectionResult.preliminaryRisk = "HIGH";
      } else if (session.riskState === "SUSPICIOUS") {
         if (detectionResult.preliminaryRisk !== "HIGH" && detectionResult.preliminaryRisk !== "CRITICAL") {
           detectionResult.preliminaryRisk = "MEDIUM";
         }
      }
    }
    
    if (session.createdAt) {
      t = String(Date.now() - session.createdAt);
    }
    console.log(`[CG-TRACE][RULE_DONE] tab=${session.tabId} t=${t}ms risk=${detectionResult.preliminaryRisk} signals=${detectionResult.signals.length}`);

    // AI Trigger Gate
    // Fast-track SAFE if there are absolutely no signals generated across the entire session.
    if (detectionResult.signals.length === 0) {
      return NextResponse.json({ accepted: false, result: { ...detectionResult, isSuspicious: false } });
    }

    // Deduplication
    const existing = await prisma.incident.findFirst({
      where: {
        url: session.currentUrl,
        userId: user.id,
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
        }
      }
    });

    if (existing) {
      return NextResponse.json({
        accepted: true,
        duplicate: true,
        dispatchStatus: "SKIPPED_DUPLICATE",
        incidentId: existing.id,
        result: detectionResult
      });
    }

        let allSignals = [...detectionResult.signals.map(s => s.type)];
        
        let incident = await prisma.incident.create({
          data: {
            userId: user.id,
            url: session.currentUrl,
            domain,
            pageTitle: session.documents.length ? session.documents[session.documents.length - 1].pageTitle || "" : "",
            pageText: session.documents.length ? session.documents[session.documents.length - 1].pageText || "" : "",
            category: detectionResult.category === "UNKNOWN" ? "OTHER_CYBERCRIME" : detectionResult.category,
            severity: detectionResult.preliminaryRisk,
            confidence: detectionResult.signals.length > 0 ? Math.max(...detectionResult.signals.map(s => s.confidence)) : 0.5,
            detectionReason: detectionResult.signals.map(s => s.description).join("; "),
            aiAnalysisStatus: "PENDING",
            reportingStatus: "PENDING",
            status: "REPORTED",
            signals: {
              create: allSignals.map((name) => ({ name, value: "detected" }))
            },
            audits: {
              create: [
                { eventType: "SESSION_DETECTED", description: "Automated Chrome Extension timeline trigger", metadata: session as any || {} }
              ]
            }
          }
        });
        console.log(`[INCIDENT] created in database with ID: ${incident.id}`);

        // 5. Evidence Screenshot Capture
        let evidenceHash = "N/A";
        let screenshotBase64 = "";
        if (body.screenshot) {
          try {
            const evidence = await storeScreenshot(incident.id, body.screenshot);
            evidenceHash = evidence.hash;
            const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(body.screenshot);
            if (match) {
               screenshotBase64 = match[2];
            }

            await prisma.evidence.create({
              data: {
                incidentId: incident.id,
                type: "SCREENSHOT",
                storagePath: evidence.storagePath,
                mimeType: evidence.mimeType,
                hash: evidence.hash,
                metadata: { capturedBy: "chrome-extension", size: evidence.size, sessionId: session.sessionId }
              }
            });
          } catch (evErr: any) {
            console.error("Screenshot storage error:", evErr);
          }
        }

        // 6. Asynchronous Deep AI Analysis via n8n
        // We do NOT block the response. We trigger webhook in background.
        if (session.createdAt) {
          t = String(Date.now() - session.createdAt);
        }
        console.log(`[CG-TRACE][AI_TRIGGER] tab=${session.tabId} t=${t}ms incidentId=${incident.id}`);
        
        
        console.log(`[AI_EVIDENCE_RECEIVED] hasScreenshot=${!!screenshotBase64} mimeType=image/jpeg imageBytes=${screenshotBase64.length} textLength=${incident.pageText ? incident.pageText.length : 0}`);
        let dispatchStatus = "N8N_NOT_CONFIGURED";

        const n8nWebhookUrl = process.env.N8N_WEBHOOK_URL || "http://localhost:5678/webhook/cyberguard";
        const n8nSecret = process.env.N8N_WEBHOOK_SECRET || process.env.CYBERGUARD_CALLBACK_SECRET || "";

        if (n8nWebhookUrl) {
          fetch(n8nWebhookUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-cyberguard-secret": n8nSecret
            },
            body: JSON.stringify({
              incidentId: incident.id,
              url: session.currentUrl,
              domain,
              pageTitle: incident.pageTitle,
              pageText: incident.pageText,
              category: incident.category,
              severity: incident.severity,
              confidence: incident.confidence,
              screenshotHash: evidenceHash,
              screenshotBase64,
              isSuspicious: true,
              session: session,
              signals: detectionResult.signals
            })
          }).then(res => {
              if (res.ok) {
                 dispatchStatus = "DISPATCHED";
                 console.log(`[CG-TRACE][N8N_START] tab=${session.tabId} incidentId=${incident.id}`);
              } else {
                 console.log(`[CG-TRACE][ERROR] tab=${session.tabId} stage=N8N_DISPATCH error=HTTP_${res.status}`);
              }
          }).catch(err => {
              console.log(`[CG-TRACE][ERROR] tab=${session.tabId} stage=N8N_DISPATCH error=${err.message}`);
          });
        }

    return NextResponse.json({
      accepted: true,
      incidentId: incident.id,
      dispatchStatus,
      result: detectionResult
    });
  } catch (error: any) {
    console.error("Error processing incident POST:", error);
    return NextResponse.json({ error: error.message || "Failed to process incident" }, { status: 500 });
  }
}
