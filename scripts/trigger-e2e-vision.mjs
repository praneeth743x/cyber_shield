import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function triggerVisionPipeline() {
  console.log("Loading test image...");
  const imagePath = 'C:/Users/prane/.gemini/antigravity/brain/778cc5a3-06d5-4dc7-a090-61f6d8ac738a/media__1789295519212.png';
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = `data:image/png;base64,${imageBuffer.toString('base64')}`;

  console.log("Triggering Next.js API...");
  const payload = {
    url: `https://rbi.sachet-async-fraud.com/login?test=${Math.random().toString(36).substring(7)}`,
    pageTitle: "RBI Urgent Login (Async)",
    pageText: "Please enter your banking details immediately for an unregistered-broker-deposit.",
    category: "FINANCIAL_FRAUD",
    severity: "HIGH",
    confidence: 0.99,
    screenshot: base64Image
  };

  const res = await fetch("http://localhost:3000/api/incidents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  console.log("Next.js Response:", data);
  if (!data.accepted) throw new Error("Incident not accepted");

  const incidentId = data.incidentId;
  console.log(`Incident ${incidentId} accepted. Polling for n8n callback...`);

  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const incident = await prisma.incident.findUnique({
      where: { id: incidentId }
    });
    
    if (incident.aiAnalysisStatus === "COMPLETED") {
       console.log("SUCCESS! n8n processed the AI vision request.");
       console.log("AI Reason:", incident.detectionReason);
       console.log("Final Confidence:", incident.confidence);
       process.exit(0);
    } else if (incident.aiAnalysisStatus === "FAILED" || incident.reportingStatus === "FAILED") {
       console.log("FAIL! n8n processing failed. Status:", incident.aiAnalysisStatus);
       process.exit(1);
    } else {
       console.log(`Polling... (status: ${incident.aiAnalysisStatus}, workflow: ${incident.status})`);
    }
  }
  
  console.log("Timeout waiting for n8n callback.");
  process.exit(1);
}

triggerVisionPipeline().catch(console.error);
