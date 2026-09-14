import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@cyberguard/database";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email");
    const userId = searchParams.get("userId");

    if (!email && !userId) {
      return NextResponse.json({ error: "Email or userId query parameter required" }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: email ? { email } : { id: userId! }
    });

    if (!user) {
      console.log("[CG-TRACE][AUTH_REQUIRED] User not found during profile check");
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const isComplete = !!(user.name && user.mobileNumber && user.stateUT && user.isOnboarded);
    if (!isComplete) {
      console.log("[CG-TRACE][REPORT_PROFILE_REQUIRED]", { userId: user.id });
    }

    return NextResponse.json({
      success: true,
      profile: {
        id: user.id,
        fullName: user.name || "",
        email: user.email,
        mobileNumber: user.mobileNumber || "",
        stateUT: user.stateUT || "",
        isOnboarded: user.isOnboarded && isComplete
      }
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch profile" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, fullName, mobileNumber, stateUT } = body;

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    if (!fullName || !fullName.trim()) {
      return NextResponse.json({ error: "Full Name is required" }, { status: 400 });
    }

    // Validate 10-digit Indian Mobile Number
    const cleanedMobile = mobileNumber ? mobileNumber.replace(/\D/g, "") : "";
    if (!cleanedMobile || !/^[6-9]\d{9}$/.test(cleanedMobile)) {
      return NextResponse.json({ error: "Please enter a valid 10-digit Indian Mobile Number starting with 6, 7, 8, or 9" }, { status: 400 });
    }

    if (!stateUT || !stateUT.trim()) {
      return NextResponse.json({ error: "State / UT selection is required" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: fullName.trim(),
        mobileNumber: cleanedMobile,
        stateUT: stateUT.trim(),
        isOnboarded: true
      }
    });

    console.log("[CG-TRACE][REPORT_PROFILE_SAVED]", {
      userId: updatedUser.id,
      fullName: updatedUser.name,
      mobileNumber: updatedUser.mobileNumber,
      stateUT: updatedUser.stateUT
    });

    return NextResponse.json({
      success: true,
      profile: {
        id: updatedUser.id,
        fullName: updatedUser.name,
        email: updatedUser.email,
        mobileNumber: updatedUser.mobileNumber,
        stateUT: updatedUser.stateUT,
        isOnboarded: updatedUser.isOnboarded
      }
    });
  } catch (error: any) {
    console.error("[CG-TRACE][PROFILE_SAVE_ERROR]", error);
    return NextResponse.json({ error: error.message || "Failed to save profile" }, { status: 500 });
  }
}
