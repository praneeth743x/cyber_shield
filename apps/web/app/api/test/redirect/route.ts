import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "single";
  const hop = searchParams.get("hop") || "1";
  const step = searchParams.get("step") || "1";
  const baseUrl = request.nextUrl.origin;

  // Final destination endpoint
  if (type === "final") {
    return NextResponse.json({
      status: "ok",
      message: "Reached verified final destination safely."
    });
  }

  // Single-hop 302 redirect
  if (type === "single") {
    return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=final`, 302);
  }

  // Multi-hop redirect (Hop 1 -> Hop 2 -> Hop 3 -> Final)
  if (type === "multihop") {
    if (hop === "1") {
      return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=multihop&hop=2`, 302);
    }
    if (hop === "2") {
      return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=multihop&hop=3`, 307);
    }
    if (hop === "3") {
      return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=final`, 302);
    }
  }

  // HTTPS to HTTP Downgrade
  if (type === "downgrade") {
    return NextResponse.redirect("http://example.com/unencrypted-http-endpoint", 302);
  }

  // Raw IP Address Target
  if (type === "ip") {
    return NextResponse.redirect("http://192.168.1.100/admin-login", 302);
  }

  // High-Risk Scam & Betting Keywords
  if (type === "scam") {
    return NextResponse.redirect("https://verify-kyc-bank-secure.top/claim-bonus-now", 302);
  }

  // Punycode / Homograph Impersonation
  if (type === "punycode") {
    return NextResponse.redirect("https://xn--pple-43d.com/login", 302);
  }

  // Circular Redirect Loop
  if (type === "circular") {
    if (step === "1") {
      return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=circular&step=2`, 302);
    }
    return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=circular&step=1`, 302);
  }

  // Slow / Timeout Simulation
  if (type === "slow") {
    await new Promise((resolve) => setTimeout(resolve, 3500));
    return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=final`, 302);
  }

  return NextResponse.redirect(`${baseUrl}/api/test/redirect?type=final`, 302);
}

export async function HEAD(request: NextRequest) {
  return GET(request);
}
