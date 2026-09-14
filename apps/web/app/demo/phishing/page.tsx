"use client";

import Link from "next/link";

export default function DemoPhishingPage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, sans-serif", padding: "40px 20px" }}>
      <div style={{ maxWidth: "480px", margin: "40px auto", background: "#1e293b", padding: "32px", borderRadius: "16px", border: "1px solid rgba(239, 68, 68, 0.4)", boxShadow: "0 20px 40px rgba(0,0,0,0.5)" }}>
        <div style={{ textAlign: "center", marginBottom: "24px" }}>
          <div style={{ display: "inline-block", padding: "4px 12px", background: "rgba(239, 68, 68, 0.2)", color: "#ef4444", borderRadius: "9999px", fontSize: "11px", fontWeight: "700", marginBottom: "12px" }}>
            DEMO SCENARIO: PHISHING
          </div>
          <h2 style={{ fontSize: "22px", fontWeight: "800" }}>Account Verification Required</h2>
          <p style={{ color: "#94a3b8", fontSize: "13px", marginTop: "6px" }}>
            demo-phish: Your online account session has expired. Sign in to verify your password immediately.
          </p>
        </div>

        <form onSubmit={(e) => e.preventDefault()} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "6px", color: "#cbd5e1" }}>User ID or Email</label>
            <input type="text" defaultValue="user@example.test" style={{ width: "100%", padding: "10px 14px", background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", color: "white", fontSize: "14px" }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "6px", color: "#cbd5e1" }}>Password Credential</label>
            <input type="password" defaultValue="password123" style={{ width: "100%", padding: "10px 14px", background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", color: "white", fontSize: "14px" }} />
          </div>
          <button type="button" style={{ width: "100%", padding: "12px", background: "#ef4444", color: "white", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer", fontSize: "14px" }}>
            Verify & Sign In
          </button>
        </form>

        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #334155", textAlign: "center" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "13px", textDecoration: "none" }}>← Back to Demo Hub</Link>
        </div>
      </div>
    </div>
  );
}
