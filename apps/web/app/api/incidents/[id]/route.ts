import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    const incident = await prisma.incident.findUnique({
      where: { id },
      include: {
        complaints: { include: { portal: true } },
        evidence: true,
        signals: true,
        audits: true
      }
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    return NextResponse.json(incident);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch incident" }, { status: 500 });
  }
}
