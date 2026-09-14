import Link from "next/link";

export default function Home() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* Hero Section */}
      <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "80px 24px 60px", textAlign: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(59, 130, 246, 0.15)", color: "#60a5fa", border: "1px solid rgba(59, 130, 246, 0.3)", padding: "6px 14px", borderRadius: "9999px", fontSize: "12px", fontWeight: "700", marginBottom: "20px" }}>
          <span>🛡️</span> REAL-TIME THREAT DETECTION & COMPLAINT AUTOMATION
        </div>
        
        <h1 style={{ fontSize: "48px", fontWeight: "800", letterSpacing: "-0.03em", lineHeight: "1.15", marginBottom: "20px" }}>
          CyberShield Cybersecurity Platform
        </h1>

        <p style={{ fontSize: "18px", color: "#94a3b8", maxWidth: "700px", margin: "0 auto 32px", lineHeight: "1.6" }}>
          Real-Time Web Threat Detection, Evidence Capture & Automated Cybercrime Reporting Platform powered by Layered Rules, Local Ollama AI, and n8n Workflow Integration.
        </p>

        <div style={{ display: "flex", justifyContent: "center", gap: "16px", flexWrap: "wrap" }}>
          <a href="/cybershield-extension.zip" download style={{ background: "#10b981", color: "white", padding: "14px 28px", borderRadius: "10px", fontWeight: "700", fontSize: "15px", textDecoration: "none", boxShadow: "0 10px 25px rgba(16, 185, 129, 0.3)" }}>
            📥 Download Extension
          </a>
          <Link href="/admin" style={{ background: "#2563eb", color: "white", padding: "14px 28px", borderRadius: "10px", fontWeight: "700", fontSize: "15px", textDecoration: "none", boxShadow: "0 10px 25px rgba(37, 99, 235, 0.3)" }}>
            🛡️ Admin Intelligence Portal
          </Link>
          <Link href="/demo" style={{ background: "rgba(255, 255, 255, 0.1)", color: "white", padding: "14px 28px", borderRadius: "10px", fontWeight: "700", fontSize: "15px", textDecoration: "none", border: "1px solid rgba(255, 255, 255, 0.2)" }}>
            🚀 Launch Safe Demo Hub
          </Link>

        </div>
      </div>

      {/* Product Workflow Pillars */}
      <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "0 24px 80px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "24px" }}>
          <div style={{ background: "#1e293b", padding: "28px", borderRadius: "16px", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            <div style={{ fontSize: "32px", marginBottom: "12px" }}>🔍</div>
            <h3 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "8px" }}>Layered Threat Detection</h3>
            <p style={{ color: "#94a3b8", fontSize: "14px", lineHeight: "1.5" }}>
              Combines URL/domain reputation rules, HTML DOM analysis, redirect chain evaluation, and local Ollama + Gemma 3 4B AI scoring.
            </p>
          </div>

          <div style={{ background: "#1e293b", padding: "28px", borderRadius: "16px", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            <div style={{ fontSize: "32px", marginBottom: "12px" }}>📸</div>
            <h3 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "8px" }}>Evidence Capture & SHA-256</h3>
            <p style={{ color: "#94a3b8", fontSize: "14px", lineHeight: "1.5" }}>
              Captures active tab evidence screenshots automatically upon threat confirmation, computes SHA-256 cryptographic hashes, and stores in Supabase Storage.
            </p>
          </div>

          <div style={{ background: "#1e293b", padding: "28px", borderRadius: "16px", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            <div style={{ fontSize: "32px", marginBottom: "12px" }}>⚡</div>
            <h3 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "8px" }}>Automated Channel Routing</h3>
            <p style={{ color: "#94a3b8", fontSize: "14px", lineHeight: "1.5" }}>
              Routes verified incidents via n8n workflows to official Indian regulatory & government complaint portals (I4C cybercrime.gov.in, Sanchar Saathi, RBI Sachet, SEBI SCORES, NCH).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
