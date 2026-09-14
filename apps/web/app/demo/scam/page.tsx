"use client";

import Link from "next/link";

export default function DemoScamPage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, sans-serif", padding: "40px 20px" }}>
      <div style={{ maxWidth: "520px", margin: "40px auto", background: "#1e293b", padding: "32px", borderRadius: "16px", border: "1px solid rgba(245, 158, 11, 0.4)", textAlign: "center" }}>
        <div style={{ display: "inline-block", padding: "4px 12px", background: "rgba(245, 158, 11, 0.2)", color: "#f59e0b", borderRadius: "9999px", fontSize: "11px", fontWeight: "700", marginBottom: "12px" }}>
          DEMO SCENARIO: ONLINE SCAM
        </div>
        <h2 style={{ fontSize: "24px", fontWeight: "800", color: "#f59e0b" }}>🎉 Congratulations! You won a $1,000 Gift Card!</h2>
        <p style={{ color: "#cbd5e1", fontSize: "14px", marginTop: "12px", lineHeight: "1.6" }}>
          demo-scam: Claim your free giftcard reward now. Urgent payment or verification required within 5 minutes to reserve your prize!
        </p>
        <button type="button" style={{ marginTop: "24px", width: "100%", padding: "14px", background: "#f59e0b", color: "#0f172a", border: "none", borderRadius: "8px", fontWeight: "800", cursor: "pointer", fontSize: "15px" }}>
          CLAIM GIFT CARD REWARD NOW
        </button>
        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #334155" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "13px", textDecoration: "none" }}>← Back to Demo Hub</Link>
        </div>
      </div>
    </div>
  );
}
