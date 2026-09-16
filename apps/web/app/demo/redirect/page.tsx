"use client";

import Link from "next/link";

export default function DemoRedirectPage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, sans-serif", padding: "40px 20px" }}>
      <div style={{ maxWidth: "520px", margin: "40px auto", background: "#1e293b", padding: "32px", borderRadius: "16px", border: "1px solid rgba(59, 130, 246, 0.4)", textAlign: "center" }}>
        <div style={{ display: "inline-block", padding: "4px 12px", background: "rgba(59, 130, 246, 0.2)", color: "#60a5fa", borderRadius: "9999px", fontSize: "11px", fontWeight: "700", marginBottom: "12px" }}>
          DEMO SCENARIO: UNAUTHORIZED REDIRECT
        </div>
        <h2 style={{ fontSize: "24px", fontWeight: "800", color: "#60a5fa" }}>🔄 Automatic Hop Ad-Loop Redirect</h2>
        <p style={{ color: "#cbd5e1", fontSize: "14px", marginTop: "12px", lineHeight: "1.6" }}>
          Simulate multi-hop ad network loops, HTTPS downgrades, and pre-click redirect protection.
        </p>
        <div style={{ marginTop: "20px" }}>
          <Link
            href="/demo/pre-click-redirect"
            style={{
              display: "inline-block",
              padding: "10px 20px",
              background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
              color: "#ffffff",
              borderRadius: "10px",
              fontSize: "14px",
              fontWeight: "600",
              textDecoration: "none"
            }}
          >
            Launch Pre-Click Redirect Test Suite ➔
          </Link>
        </div>
        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #334155" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "13px", textDecoration: "none" }}>← Back to Demo Hub</Link>
        </div>
      </div>
    </div>
  );
}
