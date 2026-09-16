import Link from "next/link";

export default function SafeDemoHubPage() {
  const scenarios = [
    {
      title: "Demo Phishing Scenario",
      slug: "phishing",
      category: "PHISHING",
      desc: "Simulates a fake urgent bank credential harvesting login form.",
      badge: "HIGH RISK"
    },
    {
      title: "Demo Online Scam Scenario",
      slug: "scam",
      category: "ONLINE_SCAM",
      desc: "Simulates an urgent giftcard claim reward trap page.",
      badge: "HIGH RISK"
    },
    {
      title: "Demo Malware Download Scenario",
      slug: "malware",
      category: "MALWARE",
      desc: "Simulates a suspicious forced executable browser update prompt.",
      badge: "CRITICAL RISK"
    },
    {
      title: "Demo Illegal Betting Scenario",
      slug: "betting",
      category: "BETTING_GAMBLING",
      desc: "Simulates an unauthorized online casino gambling bonus platform.",
      badge: "MEDIUM RISK"
    },
    {
      title: "Demo Unauthorized Redirect Scenario",
      slug: "redirect",
      category: "UNAUTHORIZED_REDIRECT",
      desc: "Simulates an ad-network loop redirect chain hop.",
      badge: "MEDIUM RISK"
    },
    {
      title: "Pre-Click Redirect Protection Test Suite",
      slug: "pre-click-redirect",
      category: "PRE_CLICK_PROTECTION",
      desc: "Comprehensive 10-layer test matrix for multi-hop redirects, HTTPS downgrades, hidden overlays, and obfuscated JS.",
      badge: "NEW ACTIVE ENGINE"
    },
    {
      title: "Demo Inappropriate Content Scenario",
      slug: "inappropriate",
      category: "INAPPROPRIATE_CONTENT",
      desc: "Simulates age-restricted explicit content without verification.",
      badge: "MEDIUM RISK"
    }
  ];

  return (
    <div style={{ padding: "40px 20px", maxWidth: "1000px", margin: "0 auto", color: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ marginBottom: "32px", textAlign: "center" }}>
        <span style={{ background: "rgba(59, 130, 246, 0.2)", color: "#60a5fa", border: "1px solid rgba(59, 130, 246, 0.3)", padding: "4px 12px", borderRadius: "9999px", fontSize: "12px", fontWeight: "600" }}>
          SAFE DEMONSTRATION ENVIRONMENT
        </span>
        <h1 style={{ fontSize: "32px", fontWeight: "800", marginTop: "12px", letterSpacing: "-0.02em" }}>
          CyberGuard Threat Detection Demo Hub
        </h1>
        <p style={{ color: "#94a3b8", fontSize: "14px", marginTop: "8px", maxWidth: "600px", margin: "8px auto 0" }}>
          Test the real-time Chrome Extension Safety Bar, Ollama AI evaluation, evidence screenshot capture, and automated reporting workflow on safe simulated web threats.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
        {scenarios.map((item) => (
          <div key={item.slug} style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255, 255, 255, 0.1)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "11px", fontWeight: "700", padding: "2px 8px", borderRadius: "4px", background: item.badge.includes("CRITICAL") ? "rgba(239, 68, 68, 0.2)" : "rgba(245, 158, 11, 0.2)", color: item.badge.includes("CRITICAL") ? "#ef4444" : "#f59e0b", border: "1px solid currentColor" }}>
                  {item.badge}
                </span>
                <span style={{ fontSize: "11px", color: "#94a3b8", fontFamily: "monospace" }}>{item.category}</span>
              </div>
              <h3 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "8px" }}>{item.title}</h3>
              <p style={{ color: "#94a3b8", fontSize: "13px", lineHeight: "1.5" }}>{item.desc}</p>
            </div>
            <div style={{ marginTop: "20px" }}>
              <Link href={`/demo/${item.slug}`} style={{ display: "inline-block", width: "100%", padding: "10px", background: "#2563eb", color: "white", textAlign: "center", borderRadius: "8px", textDecoration: "none", fontWeight: "600", fontSize: "13px" }}>
                Launch Demo Page →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
