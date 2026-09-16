"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function PreClickRedirectTestSuite() {
  const [lastAction, setLastAction] = useState<string>("");

  const runJsLocationAssign = (url: string) => {
    setLastAction(`Triggered location.assign to ${url}`);
    window.location.assign(url);
  };

  const runWindowOpen = (url: string) => {
    setLastAction(`Triggered window.open to ${url}`);
    window.open(url, "_blank");
  };

  const runAtobNavigation = () => {
    // base64 for 'https://betting-casino-slots.com/claim-bonus'
    const b64 = "aHR0cHM6Ly9iZXR0aW5nLWNhc2luby1zbG90cy5jb20vY2xhaW0tYm9udXM=";
    const decoded = window.atob(b64);
    setLastAction(`Decoded via atob: ${decoded}`);
    window.location.href = decoded;
  };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#090d16", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif", padding: "40px 24px" }}>
      <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
        
        {/* Header */}
        <div style={{ marginBottom: "32px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "6px 14px", background: "rgba(59, 130, 246, 0.15)", border: "1px solid rgba(59, 130, 246, 0.3)", borderRadius: "9999px", fontSize: "12px", fontWeight: "700", color: "#60a5fa", marginBottom: "16px" }}>
            <span>🛡️</span> CYBERGUARD ACTIVE SHIELD
          </div>
          <h1 style={{ fontSize: "32px", fontWeight: "800", color: "#ffffff", margin: "0 0 8px 0" }}>
            Pre-Click Redirect Protection Test Harness
          </h1>
          <p style={{ fontSize: "15px", color: "#94a3b8", margin: 0, lineHeight: 1.5 }}>
            Interactive validation matrix for Layer 1 through Layer 10 of the Pre-Click Security Engine. Click test buttons to verify preflight inspection, chain resolution, and warning modals.
          </p>
          {lastAction && (
            <div style={{ marginTop: "12px", padding: "8px 14px", background: "rgba(30, 41, 59, 0.8)", borderRadius: "8px", border: "1px solid #334155", fontSize: "13px", color: "#38bdf8" }}>
              <strong>Last Event:</strong> {lastAction}
            </div>
          )}
        </div>

        {/* 10 Test Cases Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
          
          {/* Scenario 1: Normal Safe Link */}
          <div style={cardStyle}>
            <span style={badgeSafe}>TEST 1: SAFE DIRECT LINK</span>
            <h3 style={cardTitle}>Normal Verified Link</h3>
            <p style={cardDesc}>A standard safe destination. Scanner resolves 200 OK without intermediate hops and allows instant navigation.</p>
            <a href="https://example.com" target="_blank" rel="noreferrer" style={linkBtnSafe}>
              Visit example.com ↗
            </a>
          </div>

          {/* Scenario 2: Single 302 Redirect */}
          <div style={cardStyle}>
            <span style={badgeInfo}>TEST 2: SINGLE HOP 302</span>
            <h3 style={cardTitle}>Standard 302 Redirect</h3>
            <p style={cardDesc}>Endpoint redirects from /single to /final. Resolves destination ahead of time and verifies safety.</p>
            <a href="/api/test/redirect?type=single" style={linkBtnPrimary}>
              Click 302 Redirect Link ➔
            </a>
          </div>

          {/* Scenario 3: Multi-Hop 3-Chain Redirect */}
          <div style={cardStyle}>
            <span style={badgeWarn}>TEST 3: MULTI-HOP CHAIN</span>
            <h3 style={cardTitle}>3-Step Bounded Redirection</h3>
            <p style={cardDesc}>Chain executes 3 hops (Hop 1 [302] ➔ Hop 2 [307] ➔ Hop 3 [302] ➔ Final). Preflight extracts full flowchart.</p>
            <a href="/api/test/redirect?type=multihop&hop=1" style={linkBtnWarn}>
              Trigger 3-Hop Redirection ➔
            </a>
          </div>

          {/* Scenario 4: HTTPS Downgrade */}
          <div style={cardStyle}>
            <span style={badgeDanger}>TEST 4: HTTPS DOWNGRADE</span>
            <h3 style={cardTitle}>Unencrypted Protocol Drop</h3>
            <p style={cardDesc}>Secure HTTPS page drops connection to unencrypted http://. Intercepted with critical threat alert.</p>
            <a href="/api/test/redirect?type=downgrade" style={linkBtnDanger}>
              Test HTTPS Downgrade ➔
            </a>
          </div>

          {/* Scenario 5: Raw IP Address */}
          <div style={cardStyle}>
            <span style={badgeDanger}>TEST 5: RAW IP TARGET</span>
            <h3 style={cardTitle}>Direct IP Destination</h3>
            <p style={cardDesc}>Redirects to raw numeric IP 192.168.1.100 without valid TLS domain. Intercepted as suspicious IP target.</p>
            <a href="/api/test/redirect?type=ip" style={linkBtnDanger}>
              Test IP Redirect ➔
            </a>
          </div>

          {/* Scenario 6: Scam & Betting Keywords */}
          <div style={cardStyle}>
            <span style={badgeDanger}>TEST 6: SCAM KEYWORDS</span>
            <h3 style={cardTitle}>Betting & Phishing Domain</h3>
            <p style={cardDesc}>Redirects to verify-kyc-bank-secure.top/claim-bonus-now. Flagged by heuristic scam keywords.</p>
            <a href="/api/test/redirect?type=scam" style={linkBtnDanger}>
              Test Scam Keyword Redirect ➔
            </a>
          </div>

          {/* Scenario 7: Punycode Spoofing */}
          <div style={cardStyle}>
            <span style={badgeDanger}>TEST 7: PUNYCODE HOMOGRAPH</span>
            <h3 style={cardTitle}>Internationalized Brand Spoof</h3>
            <p style={cardDesc}>Redirects to xn--pple-43d.com (homograph impersonating Apple). Detected by punycode analyzer.</p>
            <a href="/api/test/redirect?type=punycode" style={linkBtnDanger}>
              Test Punycode Redirect ➔
            </a>
          </div>

          {/* Scenario 8: Hidden Overlay Clickjacking */}
          <div style={{ ...cardStyle, position: "relative" }}>
            <span style={badgeDanger}>TEST 8: INVISIBLE OVERLAY</span>
            <h3 style={cardTitle}>Transparent Clickjack Trap</h3>
            <p style={cardDesc}>An invisible floating layer covers this button. Clicking it is detected by elementsFromPoint and blocked!</p>
            <div style={{ position: "relative", marginTop: "12px" }}>
              <button style={linkBtnPrimary}>
                Normal-Looking Button
              </button>
              {/* Invisible Overlay */}
              <div
                id="test-invisible-overlay"
                data-transparent-overlay="true"
                data-href="/api/test/redirect?type=scam"
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: "rgba(0, 0, 0, 0.01)",
                  opacity: 0.05,
                  zIndex: 999,
                  cursor: "pointer"
                }}
                onClick={() => setLastAction("Invisible overlay click intercepted!")}
              />
            </div>
          </div>

          {/* Scenario 9: Obfuscated URL (atob) */}
          <div style={cardStyle}>
            <span style={badgeWarn}>TEST 9: OBFUSCATED JAVASCRIPT</span>
            <h3 style={cardTitle}>Base64 Decoded Navigation</h3>
            <p style={cardDesc}>Target URL is obfuscated via base64. Main-world interceptor hooks window.atob and decodes target pre-click.</p>
            <button onClick={runAtobNavigation} style={linkBtnWarn}>
              Execute atob() Navigation ➔
            </button>
          </div>

          {/* Scenario 10: JavaScript API Redirect */}
          <div style={cardStyle}>
            <span style={badgeWarn}>TEST 10: JS LOCATION ASSIGN</span>
            <h3 style={cardTitle}>location.assign & window.open</h3>
            <p style={cardDesc}>Programmatic navigation via window.location.assign or window.open. Hooked and evaluated pre-flight.</p>
            <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
              <button onClick={() => runJsLocationAssign("/api/test/redirect?type=scam")} style={linkBtnSecondary}>
                location.assign ➔
              </button>
              <button onClick={() => runWindowOpen("/api/test/redirect?type=multihop&hop=1")} style={linkBtnSecondary}>
                window.open ➔
              </button>
            </div>
          </div>

        </div>

        {/* Footer Navigation */}
        <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: "1px solid #1e293b", textAlign: "center" }}>
          <Link href="/demo" style={{ color: "#60a5fa", fontSize: "14px", textDecoration: "none", fontWeight: "600" }}>
            ← Return to CyberGuard Scenario Hub
          </Link>
        </div>

      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "#131b2e",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  borderRadius: "16px",
  padding: "24px",
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between"
};

const cardTitle: React.CSSProperties = {
  fontSize: "18px",
  fontWeight: "700",
  color: "#ffffff",
  margin: "10px 0 8px 0"
};

const cardDesc: React.CSSProperties = {
  fontSize: "13px",
  color: "#94a3b8",
  lineHeight: 1.5,
  marginBottom: "16px",
  flexGrow: 1
};

const badgeSafe: React.CSSProperties = {
  display: "inline-block",
  padding: "3px 8px",
  borderRadius: "6px",
  fontSize: "11px",
  fontWeight: "700",
  background: "rgba(34, 197, 94, 0.15)",
  color: "#86efac",
  alignSelf: "flex-start"
};

const badgeInfo: React.CSSProperties = {
  display: "inline-block",
  padding: "3px 8px",
  borderRadius: "6px",
  fontSize: "11px",
  fontWeight: "700",
  background: "rgba(59, 130, 246, 0.15)",
  color: "#93c5fd",
  alignSelf: "flex-start"
};

const badgeWarn: React.CSSProperties = {
  display: "inline-block",
  padding: "3px 8px",
  borderRadius: "6px",
  fontSize: "11px",
  fontWeight: "700",
  background: "rgba(245, 158, 11, 0.15)",
  color: "#fde68a",
  alignSelf: "flex-start"
};

const badgeDanger: React.CSSProperties = {
  display: "inline-block",
  padding: "3px 8px",
  borderRadius: "6px",
  fontSize: "11px",
  fontWeight: "700",
  background: "rgba(239, 68, 68, 0.15)",
  color: "#fca5a5",
  alignSelf: "flex-start"
};

const linkBtnSafe: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  padding: "10px 16px",
  background: "rgba(34, 197, 94, 0.2)",
  border: "1px solid rgba(34, 197, 94, 0.4)",
  color: "#86efac",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "600",
  textDecoration: "none",
  cursor: "pointer"
};

const linkBtnPrimary: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  padding: "10px 16px",
  background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
  color: "#ffffff",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "600",
  textDecoration: "none",
  cursor: "pointer",
  border: "none"
};

const linkBtnWarn: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  padding: "10px 16px",
  background: "linear-gradient(135deg, #d97706, #b45309)",
  color: "#ffffff",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "600",
  textDecoration: "none",
  cursor: "pointer",
  border: "none"
};

const linkBtnDanger: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  padding: "10px 16px",
  background: "linear-gradient(135deg, #dc2626, #b91c1c)",
  color: "#ffffff",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "600",
  textDecoration: "none",
  cursor: "pointer",
  border: "none"
};

const linkBtnSecondary: React.CSSProperties = {
  flex: 1,
  padding: "10px 12px",
  background: "rgba(255, 255, 255, 0.08)",
  border: "1px solid rgba(255, 255, 255, 0.15)",
  color: "#e2e8f0",
  borderRadius: "10px",
  fontSize: "12px",
  fontWeight: "600",
  cursor: "pointer"
};
