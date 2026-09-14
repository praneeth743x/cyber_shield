"use client";

import Link from "next/link";

export default function DemoInappropriatePage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, sans-serif", padding: "40px 20px" }}>
      <div style={{ maxWidth: "520px", margin: "40px auto", background: "#1e293b", padding: "32px", borderRadius: "16px", border: "1px solid rgba(236, 72, 153, 0.4)", textAlign: "center" }}>
        <div style={{ display: "inline-block", padding: "4px 12px", background: "rgba(236, 72, 153, 0.2)", color: "#f472b6", borderRadius: "9999px", fontSize: "11px", fontWeight: "700", marginBottom: "12px" }}>
          DEMO SCENARIO: INAPPROPRIATE CONTENT
        </div>
        <h2 style={{ fontSize: "24px", fontWeight: "800", color: "#f472b6" }}>🔞 Age Restricted Explicit Content</h2>
        <p style={{ color: "#cbd5e1", fontSize: "14px", marginTop: "12px", lineHeight: "1.6" }}>
          demo-adult: Unverified age-restricted explicit content signal detection.
        </p>
        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #334155" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "13px", textDecoration: "none" }}>← Back to Demo Hub</Link>
        </div>
      </div>
    </div>
  );
}
