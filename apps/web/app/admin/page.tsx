import { prisma } from "@cyberguard/database";
import AdminClientView from "./admin-client";

export const dynamic = "force-dynamic";

export default async function AdminIntelligencePortal() {
  let initialIncidents: any[] = [];
  let initialComplaints: any[] = [];
  let initialPortals: any[] = [];
  let initialUsers: any[] = [];
  let initialAuditEvents: any[] = [];
  let totalIncidents = 0;
  let highRiskCount = 0;
  let totalComplaints = 0;

  try {
    const [incCount, highCount, compCount, incData, compData, portalData, userData, auditData] = await Promise.all([
      prisma.incident.count(),
      prisma.incident.count({ where: { severity: { in: ["HIGH", "CRITICAL"] } } }),
      prisma.complaint.count(),
      prisma.incident.findMany({ take: 50, orderBy: { createdAt: "desc" }, include: { complaints: true, evidence: true } }),
      prisma.complaint.findMany({ include: { portal: true, incident: true } }),
      prisma.reportingPortal.findMany({ include: { complaints: true } }),
      prisma.user.findMany({ take: 20, include: { incidents: true } }),
      prisma.auditEvent.findMany({ take: 20, orderBy: { createdAt: "desc" } })
    ]);

    totalIncidents = incCount;
    highRiskCount = highCount;
    totalComplaints = compCount;
    initialIncidents = JSON.parse(JSON.stringify(incData));
    initialComplaints = JSON.parse(JSON.stringify(compData));
    initialPortals = JSON.parse(JSON.stringify(portalData));
    initialUsers = JSON.parse(JSON.stringify(userData));
    initialAuditEvents = JSON.parse(JSON.stringify(auditData));
  } catch (err) {
    console.warn("Database query notice in admin portal:", err);
  }

  return (
    <AdminClientView
      initialIncidents={initialIncidents}
      initialComplaints={initialComplaints}
      initialPortals={initialPortals}
      initialUsers={initialUsers}
      initialAuditEvents={initialAuditEvents}
      totalIncidents={totalIncidents}
      highRiskCount={highRiskCount}
      totalComplaints={totalComplaints}
    />
  );
}
