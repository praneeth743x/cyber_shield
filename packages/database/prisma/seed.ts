import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

// Load .env file from workspace root if present
const rootEnvPath = resolve(__dirname, "../../../.env");
if (existsSync(rootEnvPath)) {
  const envConfig = readFileSync(rootEnvPath, "utf8");
  envConfig.split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || "";
      if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
      process.env[key] = process.env[key] || value;
    }
  });
}

import { PrismaClient, Category, Severity, IncidentStatus, ComplaintStatus, Role } from "@prisma/client";

const prisma = new PrismaClient();

const portals = [
  {
    name: "National Cyber Crime Reporting Portal / I4C",
    officialUrl: "https://www.cybercrime.gov.in/",
    description: "Official Indian National Cyber Crime Reporting Portal managed by I4C MHA",
    mode: "ASSISTED",
    categories: [Category.PHISHING, Category.MALWARE, Category.ONLINE_SCAM, Category.FINANCIAL_FRAUD, Category.INAPPROPRIATE_CONTENT, Category.OTHER_CYBERCRIME]
  },
  {
    name: "Sanchar Saathi / Chakshu",
    officialUrl: "https://sancharsaathi.gov.in/",
    description: "Department of Telecommunications portal for reporting suspected fraud & spam communications",
    mode: "ASSISTED",
    categories: [Category.PHISHING, Category.ONLINE_SCAM, Category.UNAUTHORIZED_REDIRECT]
  },
  {
    name: "RBI Sachet",
    officialUrl: "https://sachet.rbi.org.in/",
    description: "Reserve Bank of India portal for reporting illegal deposit taking & financial scams",
    mode: "MANUAL",
    categories: [Category.FINANCIAL_FRAUD, Category.ONLINE_SCAM]
  },
  {
    name: "SEBI SCORES",
    officialUrl: "https://scores.sebi.gov.in/",
    description: "Securities and Exchange Board of India complaint redress system for investment fraud",
    mode: "MANUAL",
    categories: [Category.FINANCIAL_FRAUD]
  },
  {
    name: "National Consumer Helpline",
    officialUrl: "https://consumerhelpline.gov.in/",
    description: "Ministry of Consumer Affairs portal for reporting e-commerce scams & deceptive trade practices",
    mode: "ASSISTED",
    categories: [Category.ONLINE_SCAM, Category.BETTING_GAMBLING]
  },
  {
    name: "TRAI Complaint Portal",
    officialUrl: "https://trai.gov.in/",
    description: "Telecom Regulatory Authority of India information & reporting guidelines for telecom spam",
    mode: "MANUAL",
    categories: [Category.PHISHING, Category.UNAUTHORIZED_REDIRECT]
  }
] as const;

async function main() {
  console.log("Cleaning existing CyberGuard database records...");
  await prisma.auditEvent.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.evidence.deleteMany();
  await prisma.detectionSignal.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.user.deleteMany();
  await prisma.reportingPortal.deleteMany();

  console.log("Seeding Reporting Portals...");
  const createdPortals = [];
  for (const p of portals) {
    createdPortals.push(
      await prisma.reportingPortal.create({
        data: {
          name: p.name,
          officialUrl: p.officialUrl,
          description: p.description,
          supportedCategories: [...p.categories],
          submissionMode: p.mode,
          isAutomatable: p.mode === "ASSISTED",
          requiresAuthentication: true,
          isActive: true
        }
      })
    );
  }

  console.log("Seeding Users...");
  const users = [];
  for (let i = 0; i < 20; i++) {
    users.push(
      await prisma.user.create({
        data: {
          name: i === 0 ? "CyberGuard Security Admin" : `Analyst User ${i}`,
          email: i === 0 ? "admin@cyberguard.demo" : `user${i}@cyberguard.test`,
          role: i === 0 ? Role.ADMIN : Role.USER,
          googleId: `google-seed-sub-${i}`
        }
      })
    );
  }

  console.log("Seeding Incidents, Signals, Evidence, Complaints, and Audit Events...");
  const categories = Object.values(Category);
  const severities = [Severity.LOW, Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL];

  for (let i = 0; i < 100; i++) {
    const category = categories[i % categories.length];
    const severity = severities[i % severities.length];
    const domain = `suspicious-demo-site-${(i % 30) + 1}.test`;
    const user = users[i % users.length];

    const incident = await prisma.incident.create({
      data: {
        userId: user.id,
        url: `https://${domain}/login-verification-step-${i}`,
        domain,
        pageTitle: `CyberGuard Synthetic Threat Demo - ${category}`,
        pageText: `Synthetic demonstration text indicating suspicious credential capture or fraud pattern #${i}`,
        category,
        severity,
        confidence: Number((0.78 + (i % 20) * 0.01).toFixed(2)),
        status: i % 2 === 0 ? IncidentStatus.REPORTED : IncidentStatus.ANALYZED,
        detectionReason: `Layered detection rule triggered: High risk domain patterns and credential harvesting signals detected for ${category}`,
        aiReason: i % 3 === 0 ? `AI (Gemma 3 4B): High risk indicators identified including deceptive form structure and brand impersonation.` : null,
        aiAnalysisStatus: i % 3 === 0 ? "COMPLETED" : "NOT_REQUESTED",
        reportingStatus: i % 2 === 0 ? "ASSISTED" : "PENDING",
        signals: {
          create: [
            { name: "brand_impersonation", value: "high_similarity" },
            { name: "form_input_type", value: "password_capture" },
            { name: "domain_age_days", value: `${(i % 15) + 1}` }
          ]
        },
        audits: {
          create: [
            { eventType: "INCIDENT_DETECTED", description: "Automated browser extension detection trigger" },
            { eventType: "AI_ANALYSIS_COMPLETED", description: "Ollama Gemma 3 4B Threat Evaluation completed" }
          ]
        }
      }
    });

    if (i < 60) {
      await prisma.evidence.create({
        data: {
          incidentId: incident.id,
          type: "SCREENSHOT",
          storagePath: `evidence/${incident.id}.png`,
          mimeType: "image/png",
          hash: `sha256-synthetic-hash-${incident.id.slice(0, 12)}`,
          metadata: { viewport: "1920x1080", timestamp: new Date().toISOString() }
        }
      });
    }

    if (i < 50) {
      const portal = createdPortals[i % createdPortals.length];
      await prisma.complaint.create({
        data: {
          incidentId: incident.id,
          portalId: portal.id,
          status: i % 4 === 0 ? ComplaintStatus.PENDING : ComplaintStatus.SUBMITTED,
          externalReference: `CG-2026-${String(i + 1).padStart(6, "0")}`,
          submittedAt: new Date(),
          responsePayload: { status: "ACCEPTED", referenceNumber: `CG-2026-${String(i + 1).padStart(6, "0")}` }
        }
      });
    }
  }

  console.log("Database seeded successfully with 20 Users, 6 Portals, 100 Incidents, 60 Evidence items, and 50 Complaints!");
}

main()
  .catch((e) => {
    console.error("Error during seed execution:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
