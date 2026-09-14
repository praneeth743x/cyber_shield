import { prisma } from "@cyberguard/database";

console.log("==========================================");
console.log(" CyberGuard Async n8n E2E Verification");
console.log("==========================================\n");

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runVerification() {
  const N8N_WEBHOOK_URL = "http://localhost:5678/webhook/cyberguard-v2";
  console.log("1. Checking n8n Reachability...");
  try {
    const n8nStatus = await fetch("http://localhost:5678/healthz");
    if (!n8nStatus.ok) throw new Error("HTTP " + n8nStatus.status);
    console.log("   [PASS] n8n server is active on localhost:5678");
  } catch (err) {
    console.log("   [FAIL] n8n server is unreachable. Please run 'npm run n8n:start'.");
    process.exit(1);
  }

  console.log("\n2. Checking Next.js Backend Reachability...");
  try {
    await fetch("http://localhost:3000/api/dashboard");
    console.log("   [PASS] Next.js is active on localhost:3000");
  } catch (err) {
    console.log("   [FAIL] Next.js server is unreachable. Please run 'npm run dev'.");
    process.exit(1);
  }

  console.log("\n3. Testing Security Boundary of Callback API...");
  const dummyPayload = {
    incidentId: "dummy-test-id",
    workflowStatus: "COMPLETED",
    category: "PHISHING",
    severity: "HIGH",
    confidence: 0.9,
    aiAnalysisStatus: "COMPLETED"
  };

  try {
    // Missing Secret
    let secRes = await fetch("http://localhost:3000/api/incidents/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dummyPayload)
    });
    if (secRes.status !== 401) throw new Error("Missing secret did not return 401. Returned: " + secRes.status);
    console.log("   [PASS] API rejected missing secret.");

    // Wrong Secret
    secRes = await fetch("http://localhost:3000/api/incidents/callback", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "x-cyberguard-secret": "wrong-secret-123"
      },
      body: JSON.stringify(dummyPayload)
    });
    if (secRes.status !== 401) throw new Error("Wrong secret did not return 401. Returned: " + secRes.status);
    console.log("   [PASS] API rejected wrong secret.");

    // Correct Secret (Should return 404 Incident not found, NOT 401)
    secRes = await fetch("http://localhost:3000/api/incidents/callback", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "x-cyberguard-secret": process.env.CYBERGUARD_CALLBACK_SECRET || "cybershield-callback-secret"
      },
      body: JSON.stringify(dummyPayload)
    });
    if (secRes.status === 401) throw new Error("Correct secret returned 401.");
    if (secRes.status !== 404) throw new Error("Expected 404 Incident Not Found, got: " + secRes.status);
    console.log("   [PASS] API accepted correct secret and validated payload.");
  } catch (err) {
    console.log("   [FAIL] Security Boundary Test failed. " + err.message);
    process.exit(1);
  }

  console.log("\n4. Triggering Async E2E Incident Ingestion...");
  const testPayload = {
    url: `https://rbi.sachet-async-fraud.com/login?test=${Math.random().toString(36).substring(7)}`,
    pageTitle: "RBI Urgent Login (Async)",
    pageText: "Please enter your banking details immediately for an unregistered-broker-deposit.",
    category: "FINANCIAL_FRAUD",
    severity: "HIGH",
    confidence: 0.99
  };

  let incidentId = null;

  try {
    const res = await fetch("http://localhost:3000/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(testPayload)
    });
    
    if (!res.ok) {
      console.log("   [FAIL] Backend returned HTTP " + res.status);
      process.exit(1);
    }
    
    const data = await res.json();
    
    if (data.duplicate) {
      console.log(`   [FAIL] Backend accepted incident but rejected dispatch due to Deduplication (${data.dispatchStatus}). Please run again.`);
      process.exit(1);
    }

    if (!data.n8nDispatched) {
      console.log(`   [FAIL] Backend dispatch failed. Explicit Reason: ${data.dispatchStatus}`);
      process.exit(1);
    }
    
    incidentId = data.incidentId;
    console.log(`   [PASS] Incident ${incidentId} accepted and async n8n webhook fired!`);
  } catch (err) {
    console.log("   [FAIL] E2E Request failed. " + err.message);
    process.exit(1);
  }

  console.log("\n5. Polling Database for Async n8n Callback...");
  let maxAttempts = 15;
  let attempt = 0;
  let success = false;
  let finalIncident = null;

  while (attempt < maxAttempts) {
    attempt++;
    process.stdout.write(`   Polling attempt ${attempt}/${maxAttempts}...\r`);
    
    finalIncident = await prisma.incident.findUnique({
      where: { id: incidentId },
      include: { 
        complaints: { include: { portal: true } },
        audits: true
      }
    });

    if (finalIncident && finalIncident.aiAnalysisStatus === "COMPLETED") {
      success = true;
      console.log(`\n   [PASS] Asynchronous Callback Received! Status updated to COMPLETED.`);
      break;
    }
    
    if (finalIncident && finalIncident.aiAnalysisStatus === "FAILED") {
      success = true;
      console.log(`\n   [PASS] Asynchronous Callback Received! Status updated to FAILED (AI offline).`);
      break;
    }

    await sleep(2000);
  }

  if (!success) {
    console.log(`\n   [FAIL] Timed out waiting for n8n callback. Make sure workflow is ACTIVATED in localhost:5678!`);
    process.exit(1);
  }

  console.log("\n6. Verifying Idempotent Persistence & Audit Trails...");
  try {
    if (finalIncident.complaints && finalIncident.complaints.length > 0) {
      const complaint = finalIncident.complaints[0];
      console.log(`   [PASS] Complaint generated for portal: ${complaint.portal.name}`);
      console.log(`   [PASS] Complaint Status: ${complaint.status} (Mode: ${complaint.portal.submissionMode})`);
      
      if (complaint.portal.submissionMode === 'MANUAL' && complaint.status !== 'PENDING') {
        throw new Error(`MANUAL mode should yield PENDING status, got ${complaint.status}`);
      }
      if (complaint.portal.submissionMode === 'MANUAL' && complaint.externalReference !== null) {
        throw new Error(`MANUAL mode should have null externalReference, got ${complaint.externalReference}`);
      }
      console.log("   [PASS] Strict state assertions passed for Complaint.");
    } else {
      console.log("   [FAIL] No complaint was generated/persisted.");
      process.exit(1);
    }

    const n8nAudit = finalIncident.audits.find(a => a.eventType === "N8N_WORKFLOW_COMPLETED");
    if (n8nAudit) {
      console.log("   [PASS] Found correct audit event: N8N_WORKFLOW_COMPLETED");
    } else {
      console.log("   [FAIL] Missing Audit event from n8n callback.");
      process.exit(1);
    }

  } catch (err) {
    console.log("   [FAIL] Database verification failed. " + err.message);
    process.exit(1);
  }

  console.log("\n========================================================");
  console.log(" SUCCESS! Asynchronous E2E n8n Pipeline is fully operational.");
  console.log("========================================================");
  process.exit(0);
}

runVerification();
