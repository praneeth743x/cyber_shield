import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { googleId, email, name, image } = body;

    if (!email) {
      return NextResponse.json({ error: "Missing required field: email" }, { status: 400 });
    }

    console.log("[CG-TRACE][GOOGLE_LOGIN_START]", { email, googleId });

    let user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          googleId: googleId || null,
          name: name || "CyberGuard User",
          image: image || null,
          isOnboarded: false
        }
      });
      console.log("[CG-TRACE][GOOGLE_LOGIN_SUCCESS] New user created:", user.id);
    } else {
      // Update googleId and lastActiveAt
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: googleId || user.googleId,
          name: name || user.name,
          image: image || user.image,
          lastActiveAt: new Date()
        }
      });
      console.log("[CG-TRACE][GOOGLE_LOGIN_SUCCESS] User logged in:", user.id);
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        googleId: user.googleId,
        fullName: user.name || "",
        mobileNumber: user.mobileNumber || "",
        stateUT: user.stateUT || "",
        isOnboarded: user.isOnboarded
      }
    });
  } catch (error: any) {
    console.error("[CG-TRACE][AUTH_ERROR]", error);
    return NextResponse.json({ error: error.message || "Failed user authentication" }, { status: 500 });
  }
}
