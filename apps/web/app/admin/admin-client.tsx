"use client";

import { useState, useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { AnalyticsView } from "./AnalyticsView";
import { addPortal, deletePortal, togglePortalStatus } from "./actions";

export default function AdminDashboardClient({ 
  initialIncidents, initialComplaints, initialPortals, initialUsers, initialAuditEvents,
  totalIncidents: initTotal, highRiskCount: initHigh, totalComplaints: initComp, preClickCount: initPreClick
}: any) {
  const [incidents, setIncidents] = useState<any[]>(initialIncidents);
  const [portals, setPortals] = useState<any[]>(initialPortals);
  const [totalIncidents, setTotalIncidents] = useState<number>(initTotal);
  const [preClickCount, setPreClickCount] = useState<number>(initPreClick || 0);
  const [highRiskCount, setHighRiskCount] = useState<number>(initHigh);
  const [totalComplaints, setTotalComplaints] = useState<number>(initComp);
  const [activeTab, setActiveTab] = useState<"ALL" | "PRE_CLICK" | "HIGH_RISK" | "REPORTED" | "PORTALS">("ALL");
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toLocaleTimeString());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [newPortalName, setNewPortalName] = useState("");
  const [newPortalEmail, setNewPortalEmail] = useState("");

  const handleTogglePortal = async (id: string, currentStatus: boolean) => {
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await togglePortalStatus(data.session.access_token, id, !currentStatus);
        setPortals(portals.map(p => p.id === id ? { ...p, isActive: !currentStatus } : p));
      }
    } catch(e) { console.error(e) }
  };

  const handleDeletePortal = async (id: string) => {
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await deletePortal(data.session.access_token, id);
        setPortals(portals.filter(p => p.id !== id));
      }
    } catch(e) { console.error(e) }
  };

  const handleAddPortal = async () => {
    if (!newPortalName || !newPortalEmail) return;
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await addPortal(data.session.access_token, newPortalName, "https://" + newPortalName.toLowerCase().replace(/ /g, "") + ".gov", newPortalEmail, "EMAIL", ["PHISHING", "MALWARE"]);
        window.location.reload();
      }
    } catch(e) { console.error(e) }
  };

  const filteredIncidents = incidents.filter(inc => {
    if (activeTab === "ALL" || activeTab === "PORTALS") return true;
    if (activeTab === "PRE_CLICK") return inc.category === "UNAUTHORIZED_REDIRECT";
    if (activeTab === "HIGH_RISK") return inc.severity === "HIGH" || inc.severity === "CRITICAL";
    if (activeTab === "REPORTED") return inc.status === "REPORTED";
    return true;
  });

  const domainsArr = Object.entries(
    incidents.reduce((acc: any, inc: any) => {
      acc[inc.domain] = (acc[inc.domain] || 0) + 1;
      return acc;
    }, {})
  ).map(([domain, count]) => ({ domain, incidents: count }))
  .sort((a: any, b: any) => b.incidents - a.incidents);

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0f172a", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif", padding: "24px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "20px", borderBottom: "1px solid rgba(255, 255, 255, 0.1)", marginBottom: "24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "linear-gradient(135deg, #2563eb, #3b82f6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px", boxShadow: "0 4px 14px rgba(37, 99, 235, 0.4)" }}>
            🛡️
          </div>
          <div>
            <h1 style={{ fontSize: "22px", fontWeight: "800", letterSpacing: "-0.02em", margin: 0, display: "flex", alignItems: "center", gap: "12px" }}>
              CyberShield Intelligence Portal
              <span style={{ fontSize: "10px", padding: "4px 8px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981", borderRadius: "20px", fontWeight: "700", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
                <span style={{ display: "inline-block", width: "6px", height: "6px", background: "#10b981", borderRadius: "50%", marginRight: "6px", boxShadow: "0 0 8px #10b981" }}></span>
                REALTIME AUTO-REFRESH ({lastUpdated})
              </span>
            </h1>
            <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>Real-time Cybercrime Analytics & Automated Government Reporting Dashboard</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <button onClick={() => setShowAnalytics(!showAnalytics)} style={{ background: showAnalytics ? "#3b82f6" : "rgba(255,255,255,0.05)", border: showAnalytics ? "1px solid #60a5fa" : "1px solid rgba(255,255,255,0.1)", color: "#fff", padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            {showAnalytics ? "Close Analytics" : "View Analytics"}
          </button>
          <button onClick={async () => { await supabaseBrowser().auth.signOut(); window.location.href = "/"; }} style={{ background: "rgba(239, 68, 68, 0.15)", color: "#ef4444", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            Logout
          </button>
        </div>
      </header>

      {showAnalytics ? (
        <AnalyticsView incidents={incidents} totalIncidents={totalIncidents} highRiskCount={highRiskCount} totalComplaints={totalComplaints} />
      ) : (
        <div style={{ display: "contents" }}>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "28px" }}>
        
        <div 
          onClick={() => setActiveTab(activeTab === "PRE_CLICK" ? "ALL" : "PRE_CLICK")}
          style={{ background: activeTab === "PRE_CLICK" ? "rgba(59, 130, 246, 0.15)" : "#1e293b", padding: "20px", borderRadius: "12px", border: activeTab === "PRE_CLICK" ? "1px solid #3b82f6" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", transition: "all 0.2s" }}
        >
          <div style={{ fontSize: "12px", color: activeTab === "PRE_CLICK" ? "#fff" : "#94a3b8", fontWeight: "600", letterSpacing: "0.05em" }}>TOTAL PRE CLICK DETECTIONS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#3b82f6" }}>{preClickCount}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Unauthorized redirects intercepted</div>
        </div>

        <div 
          onClick={() => setActiveTab(activeTab === "HIGH_RISK" ? "ALL" : "HIGH_RISK")}
          style={{ background: activeTab === "HIGH_RISK" ? "rgba(248, 113, 113, 0.15)" : "#1e293b", padding: "20px", borderRadius: "12px", border: activeTab === "HIGH_RISK" ? "1px solid #f87171" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", transition: "all 0.2s" }}
        >
          <div style={{ fontSize: "12px", color: activeTab === "HIGH_RISK" ? "#fff" : "#94a3b8", fontWeight: "600", letterSpacing: "0.05em" }}>HIGH-RISK THREATS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#f87171" }}>{highRiskCount}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>High & Critical severity</div>
        </div>

        <div 
          onClick={() => setActiveTab(activeTab === "REPORTED" ? "ALL" : "REPORTED")}
          style={{ background: activeTab === "REPORTED" ? "rgba(52, 211, 153, 0.15)" : "#1e293b", padding: "20px", borderRadius: "12px", border: activeTab === "REPORTED" ? "1px solid #34d399" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", transition: "all 0.2s" }}
        >
          <div style={{ fontSize: "12px", color: activeTab === "REPORTED" ? "#fff" : "#94a3b8", fontWeight: "600", letterSpacing: "0.05em" }}>TOTAL REPORTED THREATS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#34d399" }}>{totalComplaints}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Assisted & manual portal submissions</div>
        </div>

        <div 
          onClick={() => setActiveTab(activeTab === "PORTALS" ? "ALL" : "PORTALS")}
          style={{ background: activeTab === "PORTALS" ? "rgba(245, 158, 11, 0.15)" : "#1e293b", padding: "20px", borderRadius: "12px", border: activeTab === "PORTALS" ? "1px solid #f59e0b" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", transition: "all 0.2s" }}
        >
          <div style={{ fontSize: "12px", color: activeTab === "PORTALS" ? "#fff" : "#94a3b8", fontWeight: "600", letterSpacing: "0.05em" }}>REPORTING CHANNELS</div>
          <div style={{ fontSize: "28px", fontWeight: "800", marginTop: "4px", color: "#f59e0b" }}>{portals.length}</div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>Manage regulatory & government portals</div>
        </div>
      </div>

      {activeTab === "PORTALS" ? (
        <div style={{ background: "#1e293b", borderRadius: "12px", padding: "32px", border: "1px solid rgba(255,255,255,0.08)" }}>
          <h2 style={{ fontSize: "24px", fontWeight: "700", marginBottom: "32px", color: "#e2e8f0" }}>Manage Reporting Channels</h2>
          
          <div style={{ display: "grid", gap: "16px", marginBottom: "40px" }}>
            {portals.map((portal) => (
              <div key={portal.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255,255,255,0.03)", padding: "20px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.05)" }}>
                <div>
                  <div style={{ fontSize: "16px", fontWeight: "600", color: "#f8fafc" }}>{portal.name}</div>
                  <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "4px" }}>{portal.contactEmail || "No Email"} • {portal.supportedCategories?.join(", ") || "All Categories"}</div>
                </div>
                <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                  <button 
                    onClick={() => handleTogglePortal(portal.id, portal.isActive)}
                    style={{ background: portal.isActive ? "rgba(16, 185, 129, 0.2)" : "rgba(255,255,255,0.1)", color: portal.isActive ? "#10b981" : "#94a3b8", border: "none", padding: "8px 16px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                  >
                    {portal.isActive ? "Active" : "Inactive"}
                  </button>
                  <button 
                    onClick={() => handleDeletePortal(portal.id)}
                    style={{ background: "rgba(239, 68, 68, 0.2)", color: "#ef4444", border: "none", padding: "8px 16px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ background: "rgba(0,0,0,0.2)", padding: "24px", borderRadius: "12px", border: "1px dashed rgba(255,255,255,0.1)" }}>
            <h3 style={{ fontSize: "16px", fontWeight: "600", marginBottom: "16px", color: "#e2e8f0" }}>Register New Agency Portal</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", alignItems: "end" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Agency Name</label>
                <input value={newPortalName} onChange={e => setNewPortalName(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. Cyber Crime Unit" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Official Email</label>
                <input value={newPortalEmail} onChange={e => setNewPortalEmail(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. report@police.gov" />
              </div>
              <div>
                <button onClick={handleAddPortal} style={{ width: "100%", background: "#3b82f6", color: "#fff", border: "none", padding: "12px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>Add Portal</button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "24px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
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
                    {filteredIncidents.slice(0, 10).map((inc) => (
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
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
              <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "14px" }}>Top Reported Suspicious Domains</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {domainsArr.slice(0, 5).map((d: any) => (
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
      )}
      </div>
      )}
    </div>
  );
}
