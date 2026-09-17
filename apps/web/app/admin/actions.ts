"use server";

import { prisma } from "@cyberguard/database";
import { supabaseAdmin } from "@/lib/supabase";

export async function fetchAdminData(token: string, dateStr?: string, activeFilter: string = "ALL") {
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) {
    return { serverError: "Unauthorized: Invalid Google token" };
  }

  const ADMIN_EMAIL = "praneeth743x@gmail.com";
  if (data.user.email !== ADMIN_EMAIL) {
    return { serverError: `Access Denied: ${data.user.email} does not have admin privileges.` };
  }

  try {

  let dateFilter: any = {};
  let incidentFilter: any = {};
  
  if (activeFilter === "REPORTED") {
    incidentFilter.status = "REPORTED";
  } else if (activeFilter === "HIGH_RISK") {
    incidentFilter.severity = { in: ["HIGH", "CRITICAL"] };
  }

  
  if (dateStr) {
    const start = new Date(dateStr);
    start.setHours(0, 0, 0, 0);
    const end = new Date(dateStr);
    end.setHours(23, 59, 59, 999);
    dateFilter = { createdAt: { gte: start, lte: end } };
    incidentFilter = { ...incidentFilter, ...dateFilter };
  }

  const [
    allDetectedCount,
    highRiskCount,
    reportedCount,
    preClickCount,
    incData,
    compData,
    portalData,
    userData,
    auditData
  ] = await Promise.all([
    prisma.incident.count({ where: dateFilter }),
    prisma.incident.count({ where: { severity: { in: ["HIGH", "CRITICAL"] }, ...dateFilter } }),
    prisma.incident.count({ where: { status: "REPORTED", ...dateFilter } }),
    prisma.incident.count({ where: { category: "UNAUTHORIZED_REDIRECT", ...dateFilter } }),
    prisma.incident.findMany({ 
      where: incidentFilter, 
      take: 35, 
      orderBy: { createdAt: "desc" }, 
      include: { 
        evidence: {
          select: { id: true, type: true, storagePath: true, mimeType: true, hash: true, metadata: true }
        }, 
        user: true, 
        audits: true 
      } 
    }),
    prisma.complaint.findMany({ where: { ...dateFilter }, take: 20, include: { portal: true } }),
    prisma.reportingPortal.findMany({ include: { complaints: true } }),
    prisma.user.findMany({ take: 10 }),
    prisma.auditEvent.findMany({ where: { ...dateFilter }, take: 15, orderBy: { createdAt: "desc" } })
  ]);

  return {
    totalIncidents: allDetectedCount,
    preClickCount: preClickCount,
    highRiskCount: highRiskCount,
    totalReported: reportedCount,
    totalComplaints: reportedCount, // Legacy variable name fallback
    initialIncidents: JSON.parse(JSON.stringify(incData)),
    initialComplaints: JSON.parse(JSON.stringify(compData)),
    initialPortals: JSON.parse(JSON.stringify(portalData)),
    initialUsers: JSON.parse(JSON.stringify(userData)),
    initialAuditEvents: JSON.parse(JSON.stringify(auditData)),
    user: data.user
  };
  } catch (e: any) {
    return { serverError: `Database Error: ${e.message}` };
  }
}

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

export async function addPortal(token: string, name: string, officialUrl: string, officialEmail: string, submissionMode: string, supportedCategories: string[]) {
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) {
    throw new Error("Unauthorized");
  }

  const safeCategories = (supportedCategories && supportedCategories.length > 0)
    ? supportedCategories.map(toPrismaCategory)
    : ["PHISHING", "MALWARE", "FINANCIAL_FRAUD", "BETTING_GAMBLING", "INAPPROPRIATE_CONTENT", "UNAUTHORIZED_REDIRECT", "ONLINE_SCAM"];

  await prisma.reportingPortal.create({
    data: {
      name,
      officialUrl,
      description: "Custom Agency Portal",
      contactEmail: officialEmail,
      submissionMode,
      supportedCategories: safeCategories as any,
    }
  });
}

export async function deletePortal(token: string, portalId: string) {
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) {
    throw new Error("Unauthorized");
  }

  await prisma.reportingPortal.delete({
    where: { id: portalId }
  });
}

export async function togglePortalStatus(token: string, portalId: string, isActive: boolean) {
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) {
    throw new Error("Unauthorized");
  }

  await prisma.reportingPortal.update({
    where: { id: portalId },
    data: { isActive }
  });
}
