import { NextRequest, NextResponse } from "next/server";

// Global in-memory cache for extension onboarding sessions by extId
const extensionSessions = new Map<string, { user: any; profile: any; timestamp: number }>();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const extId = searchParams.get("extId");

    if (!extId) {
      return NextResponse.json({ error: "Missing extId query parameter" }, { status: 400 });
    }

    const session = extensionSessions.get(extId);

    if (!session) {
      return NextResponse.json({ success: false, message: "No active session found for this extension ID" });
    }

    return NextResponse.json({
      success: true,
      user: session.user,
      profile: session.profile,
      isOnboarded: true
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch extension session" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { extId, user, profile } = body;

    if (!extId || !user) {
      return NextResponse.json({ error: "Missing extId or user payload" }, { status: 400 });
    }

    extensionSessions.set(extId, {
      user,
      profile,
      timestamp: Date.now()
    });

    console.log("[CG-TRACE][EXTENSION_SESSION_SAVED]", { extId, email: user.email });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to save extension session" }, { status: 500 });
  }
}
