import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";
import { generateSignals } from "@cyberguard/detection";
import { incidentInput } from "@cyberguard/shared";
import { storeScreenshot } from "@/lib/evidence-storage";

function safeGetHostname(rawUrl?: string | null): string {
  if (!rawUrl) return "unknown-domain.com";
  try {
    return new URL(rawUrl).hostname;
  } catch {
    try {
      return new URL(decodeURIComponent(rawUrl)).hostname;
    } catch {
      const match = String(rawUrl).match(/^(?:https?:\/\/)?([^/:\?#]+)/i);
      return match ? match[1] : "unknown-domain.com";
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    if (rawBody && rawBody.session && !rawBody.session.currentUrl) {
      rawBody.session.currentUrl = rawBody.session.documents?.[0]?.url || "https://unknown-session.com";
    }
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

    const domain = safeGetHostname(session.currentUrl);
    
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

    // Ensure at least one telemetry signal exists if none were generated yet
    if (detectionResult.signals.length === 0) {
      detectionResult.signals.push({
        signalId: "sig_" + Math.random().toString(36).substring(2, 8),
        sessionId: session.sessionId || "sess_live",
        documentId: session.currentDocumentId || "doc_live",
        type: "PAGE_SCANNED",
        source: "chrome-extension",
        confidence: 0.7,
        description: `Live CyberShield automated threat monitoring scan for ${domain}`,
        timestamp: Date.now()
      } as any);
    }

    // Determine category and severity from session or detection engine
    const sessionCat = (session.category as string) || detectionResult.category;
    let rawCategory = sessionCat === "UNKNOWN" || !sessionCat ? "ONLINE_SCAM" : sessionCat;
    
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
    const finalCategory = toPrismaCategory(rawCategory);

    let finalSeverity = detectionResult.preliminaryRisk || "MEDIUM";
    if (session.riskState === "HIGH_RISK" || session.riskState === "CONFIRMED_THREAT") {
      finalSeverity = "HIGH";
    } else if (session.riskState === "WARNING") {
      finalSeverity = "HIGH";
    }

    // Deduplication
    let allSignals = [...detectionResult.signals.map(s => s.type)];
        
        let incident = await prisma.incident.create({
          data: {
            userId: user.id,
            url: session.currentUrl,
            domain,
            pageTitle: (session.documents && session.documents.length) ? session.documents[session.documents.length - 1]?.pageTitle || "" : "",
            pageText: (session.documents && session.documents.length) ? (session.documents[session.documents.length - 1]?.pageText || "").slice(0, 2000) : "",
            category: finalCategory as any,
            severity: finalSeverity as any,
            confidence: detectionResult.signals.length > 0 ? Math.max(...detectionResult.signals.map(s => s.confidence)) : 0.7,
            detectionReason: detectionResult.signals.map(s => s.description).join("; "),
            aiAnalysisStatus: "PENDING",
            reportingStatus: "PENDING",
            status: "DETECTED",
            signals: {
              create: allSignals.map((name) => ({ name, value: "detected" }))
            },
            audits: {
              create: [
                { eventType: "SESSION_DETECTED", description: "Automated Chrome Extension timeline trigger", metadata: { sessionId: session.sessionId, currentUrl: session.currentUrl, category: finalCategory } },
                ...((session.originUrl || (session.documents && session.documents.length > 1)) ? [{
                  eventType: "PRECLICK_REDIRECT_LINEAGE",
                  description: `Origin Landing Page: ${(session as any).originUrl || (session.documents[0]?.url || 'Origin Site')}`,
                  metadata: {
                    originUrl: (session as any).originUrl || (session.documents && session.documents.length > 1 ? session.documents[0].url : null),
                    originDomain: (session as any).originDomain || (session.documents && session.documents.length > 1 ? safeGetHostname(session.documents[0].url) : null),
                    targetUrl: session.currentUrl,
                    redirectLineage: (session as any).redirectLineage || `Origin Page -> Deceptive Pre-Click Overlay -> ${domain}`
                  }
                }] : []),
                ...(body.securitySnapshot ? [{
                  eventType: "PAGE_SECURITY_SNAPSHOT",
                  description: `Autonomous whole-page scan: ${body.securitySnapshot.detectedCategories?.join(", ") || "SAFE"} (riskScore: ${body.securitySnapshot.localRiskScore})`,
                  metadata: {
                    scanId: body.securitySnapshot.scanId,
                    domStats: body.securitySnapshot.domStats,
                    detectedCategories: body.securitySnapshot.detectedCategories,
                    localRiskScore: body.securitySnapshot.localRiskScore,
                    overlay: body.securitySnapshot.overlay,
                    formsCount: body.securitySnapshot.forms?.length || 0,
                    scriptsCount: body.securitySnapshot.scripts?.totalScripts || 0,
                    runtimeSignalsCount: body.securitySnapshot.runtimeSignals?.length || 0
                  }
                }] : [])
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
                metadata: {
                  capturedBy: "chrome-extension",
                  size: evidence.size,
                  sessionId: session.sessionId,
                  publicUrl: evidence.publicUrl || null
                }
              }
            });
          } catch (evErr: any) {
            console.error("Screenshot storage error:", evErr);
          }
        }

        // 6. Direct Gemini Multimodal AI Analysis & n8n Async Dispatch
        if (session.createdAt) {
          t = String(Date.now() - session.createdAt);
        }
        console.log(`[CG-TRACE][AI_TRIGGER] tab=${session.tabId} t=${t}ms incidentId=${incident.id}`);
        console.log(`[AI_EVIDENCE_RECEIVED] hasScreenshot=${!!screenshotBase64} mimeType=image/jpeg imageBytes=${screenshotBase64.length} textLength=${incident.pageText ? incident.pageText.length : 0}`);

        // Async Server-side Gemini Vision/Text AI Evaluation
        const geminiApiKey = process.env.GEMINI_API_KEY || "AQ.Ab8RN6JIUpzGr1wALEXtGLoR5exX2xJ2DOMa6SFcffrclxkOsw";
        if (geminiApiKey) {
          (async () => {
            try {
              const promptText = `Analyze this webpage screenshot and page text for cyber security threats. Check for: 1. ILLEGAL_BETTING (betting, casino, satta), 2. PHISHING_SCAM (credential theft, bank scam), 3. MALWARE_DISTRIBUTION (fake download/install/update button), 4. INAPPROPRIATE_CONTENT (adult content). Return JSON: {"isThreat": boolean, "category": "ILLEGAL_BETTING" | "PHISHING_SCAM" | "MALWARE_DISTRIBUTION" | "INAPPROPRIATE_CONTENT" | "SAFE", "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE", "reason": "concise description of visual and text evidence"}`;
              const models = ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"];
              let isAiSuccess = false;
              for (const m of models) {
                if (isAiSuccess) break;
                try {
                  const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${geminiApiKey}`;
                  let domContext = "";
              if (body.securitySnapshot) {
                const s = body.securitySnapshot;
                domContext = `\nDOM Telemetry: Forms=${s.domStats?.formsCount || 0}, Links=${s.domStats?.linksCount || 0}, Scripts=${s.domStats?.scriptsCount || 0}, Iframes=${s.domStats?.iframesCount || 0}, OverlayDetected=${s.overlay?.overlayDetected || false}, DetectedCategories=${s.detectedCategories?.join(",") || "NONE"}`;
              }
              const parts: any[] = [{ text: `${promptText}\nURL: ${session.currentUrl}\nTitle: ${incident.pageTitle}\nText: ${(incident.pageText || '').slice(0, 1000)}${domContext}` }];
                  if (screenshotBase64) {
                    parts.push({ inline_data: { mime_type: "image/jpeg", data: screenshotBase64 } });
                  }
                  const res = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ contents: [{ parts }], generationConfig: { response_mime_type: "application/json" } })
                  });
                  if (res.ok) {
                    const gData = await res.json();
                    const txt = gData.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (txt) {
                      const parsedAi = JSON.parse(txt);
                      let rawAiCat = parsedAi.category || incident.category;
                      const mappedCat = toPrismaCategory(rawAiCat);
                      await prisma.incident.update({
                        where: { id: incident.id },
                        data: {
                          aiAnalysisStatus: "COMPLETED",
                          aiReason: parsedAi.reason || "Gemini AI multimodal evaluation completed.",
                          category: mappedCat,
                          severity: (parsedAi.severity && parsedAi.severity !== "SAFE" ? parsedAi.severity : incident.severity) as any,
                        }
                      });
                      isAiSuccess = true;
                      console.log(`[API_INCIDENTS][AI_COMPLETED] incidentId=${incident.id} cat=${mappedCat} sev=${parsedAi.severity}`);
                    }
                  }
                } catch (mErr: any) {
                  console.warn(`[API_INCIDENTS] Gemini model ${m} notice:`, mErr.message);
                }
              }

              if (!isAiSuccess) {
                // Fallback guarantee: mark aiAnalysisStatus as COMPLETED using local rule engine category
                await prisma.incident.update({
                  where: { id: incident.id },
                  data: {
                    aiAnalysisStatus: "COMPLETED",
                    aiReason: `Rule Engine Evaluation Completed: ${incident.detectionReason || 'Pattern scan analysis complete.'}`
                  }
                });
              }
            } catch (aiErr: any) {
              console.warn("[API_INCIDENTS] Server AI evaluation notice:", aiErr.message);
            }
          })();
        }

        let dispatchStatus = "N8N_NOT_CONFIGURED";
        const n8nWebhookUrl = process.env.N8N_WEBHOOK_URL || "http://localhost:5678/webhook/cyberguard";
        const n8nSecret = process.env.N8N_WEBHOOK_SECRET || process.env.CYBERGUARD_CALLBACK_SECRET || "";

        if (n8nWebhookUrl) {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3000);
          fetch(n8nWebhookUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-cyberguard-secret": n8nSecret
            },
            signal: controller.signal,
            body: JSON.stringify({
              incidentId: incident.id,
              url: session.currentUrl,
              domain,
              pageTitle: incident.pageTitle,
              pageText: (incident.pageText || "").replace(/\b(?:\d[ -]*?){13,16}\b/g, "[REDACTED_CARD]").replace(/\b\d{3,4}\b(?=.*(?:cvv|cvc|security code))/gi, "[REDACTED_CVV]").replace(/\b\d{4,8}\b(?=.*(?:otp|one time password|pin))/gi, "[REDACTED_OTP]"),
              category: incident.category,
              severity: incident.severity,
              confidence: incident.confidence,
              screenshotHash: evidenceHash,
              screenshotBase64,
              isSuspicious: true,
              session: session,
              threatState: session.threatState,
              navigationChain: session.navigationChain,
              signals: detectionResult.signals
            })
          }).then(res => {
              clearTimeout(timeoutId);
              if (res.ok) {
                 dispatchStatus = "DISPATCHED";
                 console.log(`[CG-TRACE][N8N_START] tab=${session.tabId} incidentId=${incident.id}`);
              } else {
                 console.log(`[CG-TRACE][ERROR] tab=${session.tabId} stage=N8N_DISPATCH error=HTTP_${res.status}`);
              }
          }).catch(err => {
              clearTimeout(timeoutId);
              console.log(`[CG-TRACE][ERROR] tab=${session.tabId} stage=N8N_DISPATCH error=${err.message} (local fallback active)`);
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
