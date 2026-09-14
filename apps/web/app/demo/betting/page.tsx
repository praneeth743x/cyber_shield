"use client";

import Link from "next/link";

export default function DemoBettingPage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, sans-serif", padding: "40px 20px" }}>
      <div style={{ maxWidth: "520px", margin: "40px auto", background: "#1e293b", padding: "32px", borderRadius: "16px", border: "1px solid rgba(168, 85, 247, 0.4)", textAlign: "center" }}>
        <div style={{ display: "inline-block", padding: "4px 12px", background: "rgba(168, 85, 247, 0.2)", color: "#c084fc", borderRadius: "9999px", fontSize: "11px", fontWeight: "700", marginBottom: "12px" }}>
          DEMO SCENARIO: ILLEGAL BETTING
        </div>
        <h2 style={{ fontSize: "24px", fontWeight: "800", color: "#c084fc" }}>🎰 500% Instant Casino Deposit Bonus!</h2>
        <p style={{ color: "#cbd5e1", fontSize: "14px", marginTop: "12px", lineHeight: "1.6" }}>
          demo-bet: Place instant bets online. Guaranteed betting odds and instant jackpot payout on unauthorized betting platform.
        </p>
        <button type="button" style={{ marginTop: "24px", width: "100%", padding: "14px", background: "#9333ea", color: "white", border: "none", borderRadius: "8px", fontWeight: "800", cursor: "pointer", fontSize: "15px" }}>
          DEPOSIT & PLAY NOW
        </button>
        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #334155" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "13px", textDecoration: "none" }}>← Back to Demo Hub</Link>
        </div>
      </div>
    </div>
  );
}
