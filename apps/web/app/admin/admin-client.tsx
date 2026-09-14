"use client";

import { useState, useEffect } from "react";

interface AdminClientViewProps {
  initialIncidents: any[];
  initialComplaints: any[];
  initialPortals: any[];
  initialUsers: any[];
  initialAuditEvents: any[];
  totalIncidents: number;
  highRiskCount: number;
  totalComplaints: number;
}

export default function AdminClientView({
  initialIncidents,
  initialComplaints,
  initialPortals,
  initialUsers,
  initialAuditEvents,
  totalIncidents: initTotal,
  highRiskCount: initHigh,
  totalComplaints: initComp
}: AdminClientViewProps) {
  const [incidents, setIncidents] = useState<any[]>(initialIncidents);
  const [totalIncidents, setTotalIncidents] = useState<number>(initTotal);
  const [highRiskCount, setHighRiskCount] = useState<number>(initHigh);
  const [totalComplaints, setTotalComplaints] = useState<number>(initComp);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toLocaleTimeString());

  // Real-time polling every 5 seconds
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        setIsRefreshing(true);
        const res = await fetch("/api/incidents");
        if (res.ok) {
          const freshData = await res.json();
          if (Array.isArray(freshData)) {
            setIncidents(freshData);
            setTotalIncidents(freshData.length);
            setHighRiskCount(freshData.filter((i) => i.severity === "HIGH" || i.severity === "CRITICAL").length);
            setLastUpdated(new Date().toLocaleTimeString());
          }
        }
      } catch (e) {
        // Silent polling error handling
      } finally {
        setIsRefreshing(false);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // Domain intelligence aggregation
  const domainMap = new Map<string, { domain: string; incidents: number; complaints: number; lastSeen: string }>();
  incidents.forEach((inc) => {
    const existing = domainMap.get(inc.domain) || { domain: inc.domain, incidents: 0, complaints: 0, lastSeen: inc.createdAt };
    existing.incidents += 1;
    existing.complaints += inc.complaints ? inc.complaints.length : 0;
    domainMap.set(inc.domain, existing);
  });
  const domains = Array.from(domainMap.values()).sort((a, b) => b.incidents - a.incidents);

  // Category statistics aggregation
  const categoriesList = ["PHISHING", "MALWARE", "ONLINE_SCAM", "FINANCIAL_FRAUD", "BETTING_GAMBLING", "UNAUTHORIZED_REDIRECT", "INAPPROPRIATE_CONTENT", "OTHER_CYBERCRIME"];
  const categoryStats = categoriesList.map((cat) => {
    const catIncidents = incidents.filter((i) => i.category === cat);
    return {
      category: cat,
      incidentCount: catIncidents.length,
      reportedCount: catIncidents.filter((i) => i.status === "REPORTED").length
    };
  });

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif", padding: "24px" }}>
      {/* Header Bar */}
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "20px", borderBottom: "1px solid rgba(255, 255, 255, 0.1)", marginBottom: "24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "linear-gradient(135deg, #2563eb, #3b82f6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px", boxShadow: "0 4px 14px rgba(37, 99, 235, 0.4)" }}>
            🛡️
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h1 style={{ fontSize: "22px", fontWeight: "800", letterSpacing: "-0.02em" }}>CyberShield Intelligence Portal</h1>
              <span style={{ fontSize: "10px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981", border: "1px solid rgba(16, 185, 129, 0.3)", padding: "2px 8px", borderRadius: "9999px", fontWeight: "700" }}>
                ● REALTIME AUTO-REFRESH ({lastUpdated})
              </span>
            </div>
            <p style={{ fontSize: "12px", color: "#94a3b8" }}>Real-time Cybercrime Analytics & Automated Government Reporting Dashboard</p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <a href="/demo" style={{ background: "rgba(59, 130, 246, 0.15)", color: "#60a5fa", border: "1px solid rgba(59, 130, 246, 0.3)", padding: "8px 16px", borderRadius: "8px", fontSize: "12px", fontWeight: "600", textDecoration: "none" }}>
            🚀 Open Safe Demo Hub
          </a>
          <a href="/dashboard" style={{ background: "#334155", color: "#f8fafc", padding: "8px 16px", borderRadius: "8px", fontSize: "12px", fontWeight: "600", textDecoration: "none" }}>
            User Dashboard
          </a>
        </div>
      </header>

      {/* Primary KPI Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "28px" }}>
        <div style={{ background: "#1e293b", padding: "20px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: "600" }}>TOTAL INCIDENTS DETECTED</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#3b82f6" }}>{totalIncidents}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Across active browser monitoring</div>
        </div>

        <div style={{ background: "#1e293b", padding: "20px", borderRadius: "12px", border: "1px solid rgba(239, 68, 68, 0.2)" }}>
          <div style={{ fontSize: "12px", color: "#ef4444", fontWeight: "600" }}>HIGH-RISK THREATS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#ef4444" }}>{highRiskCount}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>High & Critical severity</div>
        </div>

        <div style={{ background: "#1e293b", padding: "20px", borderRadius: "12px", border: "1px solid rgba(16, 185, 129, 0.2)" }}>
          <div style={{ fontSize: "12px", color: "#10b981", fontWeight: "600" }}>COMPLAINTS ROUTED</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#10b981" }}>{totalComplaints}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Assisted & manual portal submissions</div>
        </div>

        <div style={{ background: "#1e293b", padding: "20px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: "600" }}>REPORTING CHANNELS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#f59e0b" }}>{initialPortals.length || 6}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Active regulatory & government portals</div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "24px" }}>
        {/* Left Column: Recent Incidents & Categories */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* Incidents Table */}
          <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "16px" }}>Real-time Incident Stream</h2>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8" }}>
                    <th style={{ padding: "10px" }}>INCIDENT ID</th>
                    <th style={{ padding: "10px" }}>DOMAIN / URL</th>
                    <th style={{ padding: "10px" }}>CATEGORY</th>
                    <th style={{ padding: "10px" }}>SEVERITY</th>
                    <th style={{ padding: "10px" }}>CONFIDENCE</th>
                    <th style={{ padding: "10px" }}>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.slice(0, 10).map((inc) => (
                    <tr key={inc.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <td style={{ padding: "12px 10px", fontFamily: "monospace", color: "#60a5fa" }}>{inc.id.slice(0, 8)}...</td>
                      <td style={{ padding: "12px 10px" }}>
                        <div style={{ fontWeight: "600" }}>{inc.domain}</div>
                        <div style={{ fontSize: "10px", color: "#64748b" }}>{inc.url.slice(0, 35)}...</div>
                      </td>
                      <td style={{ padding: "12px 10px" }}>
                        <span style={{ padding: "2px 8px", borderRadius: "4px", background: "rgba(59, 130, 246, 0.15)", color: "#3b82f6", fontWeight: "600", fontSize: "10px" }}>
                          {inc.category}
                        </span>
                      </td>
                      <td style={{ padding: "12px 10px" }}>
                        <span style={{ padding: "2px 8px", borderRadius: "4px", background: inc.severity === "HIGH" || inc.severity === "CRITICAL" ? "rgba(239, 68, 68, 0.2)" : "rgba(245, 158, 11, 0.2)", color: inc.severity === "HIGH" || inc.severity === "CRITICAL" ? "#ef4444" : "#f59e0b", fontWeight: "700", fontSize: "10px" }}>
                          {inc.severity}
                        </span>
                      </td>
                      <td style={{ padding: "12px 10px", fontWeight: "600" }}>{Math.round(inc.confidence * 100)}%</td>
                      <td style={{ padding: "12px 10px" }}>
                        <span style={{ color: inc.status === "REPORTED" ? "#10b981" : "#f59e0b", fontWeight: "600" }}>{inc.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Category Breakdown Table */}
          <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "16px" }}>Category Analytics & Complaint Routing</h2>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8" }}>
                    <th style={{ padding: "10px" }}>CATEGORY</th>
                    <th style={{ padding: "10px" }}>INCIDENTS</th>
                    <th style={{ padding: "10px" }}>REPORTED</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryStats.map((item) => (
                    <tr key={item.category} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <td style={{ padding: "10px", fontWeight: "600" }}>{item.category}</td>
                      <td style={{ padding: "10px" }}>{item.incidentCount}</td>
                      <td style={{ padding: "10px", color: "#10b981", fontWeight: "600" }}>{item.reportedCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Reporting Portals & Domain Intel */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* Government Reporting Channels Directory */}
          <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "14px" }}>Official Reporting Portals</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {initialPortals.slice(0, 6).map((portal: any) => (
                <div key={portal.id} style={{ background: "rgba(15, 23, 42, 0.6)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "13px", fontWeight: "700", color: "#f8fafc" }}>{portal.name}</span>
                    <span style={{ fontSize: "10px", fontWeight: "600", padding: "2px 6px", borderRadius: "4px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981" }}>
                      {portal.submissionMode}
                    </span>
                  </div>
                  <a href={portal.officialUrl} target="_blank" rel="noreferrer" style={{ fontSize: "11px", color: "#60a5fa", marginTop: "4px", display: "inline-block", textDecoration: "none" }}>
                    🔗 {portal.officialUrl}
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* Top Reported Domains */}
          <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "14px" }}>Top Reported Suspicious Domains</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {domains.slice(0, 5).map((d) => (
                <div key={d.domain} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px", background: "rgba(15, 23, 42, 0.5)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#ef4444" }}>{d.domain}</div>
                    <div style={{ fontSize: "10px", color: "#64748b" }}>Incidents: {d.incidents}</div>
                  </div>
                  <span style={{ fontSize: "10px", background: "rgba(239,68,68,0.2)", color: "#ef4444", padding: "2px 6px", borderRadius: "4px", fontWeight: "700" }}>
                    FLAGGED
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
