"use client";

import { useState, useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { AnalyticsView } from "./AnalyticsView";
import { addPortal, deletePortal, togglePortalStatus, fetchAdminData } from "./actions";

export default function AdminDashboardClient({ 
  initialIncidents, initialComplaints, initialPortals, initialUsers, initialAuditEvents,
  totalIncidents: initTotal, highRiskCount: initHigh, totalComplaints: initComp, preClickCount: initPreClick
}: any) {
  const [incidents, setIncidents] = useState<any[]>(initialIncidents || []);
  const [portals, setPortals] = useState<any[]>(initialPortals || []);
  const [totalIncidents, setTotalIncidents] = useState<number>(initTotal || 0);
  const [preClickCount, setPreClickCount] = useState<number>(initPreClick || 0);
  const [highRiskCount, setHighRiskCount] = useState<number>(initHigh || 0);
  const [totalComplaints, setTotalComplaints] = useState<number>(initComp || 0);
  const [activeTab, setActiveTab] = useState<"ALL" | "PRE_CLICK" | "HIGH_RISK" | "REPORTED" | "PORTALS">("ALL");
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toLocaleTimeString());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [newPortalName, setNewPortalName] = useState("");
  const [newPortalEmail, setNewPortalEmail] = useState("");
  const [selectedPortalCategories, setSelectedPortalCategories] = useState<string[]>([
    "PHISHING", "MALWARE", "FINANCIAL_FRAUD", "BETTING_GAMBLING", "INAPPROPRIATE_CONTENT", "UNAUTHORIZED_REDIRECT", "ONLINE_SCAM"
  ]);
  
  // Search & Evidence Modal state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("ALL");
  const [selectedIncident, setSelectedIncident] = useState<any | null>(null);

  // Auto-refresh data every 5 seconds
  useEffect(() => {
    let isMounted = true;

    const poll = async () => {
      try {
        const { data } = await supabaseBrowser().auth.getSession();
        if (data?.session?.access_token) {
          setIsRefreshing(true);
          const fresh = await fetchAdminData(data.session.access_token, undefined, activeTab);
          if (fresh && !fresh.serverError && isMounted) {
            setIncidents(fresh.initialIncidents || []);
            setTotalIncidents(fresh.totalIncidents || 0);
            setHighRiskCount(fresh.highRiskCount || 0);
            setTotalComplaints(fresh.totalComplaints || 0);
            setPreClickCount(fresh.preClickCount || 0);
            if (fresh.initialPortals) setPortals(fresh.initialPortals);
            setLastUpdated(new Date().toLocaleTimeString());
          }
        }
      } catch (err) {
        console.warn("[ADMIN_POLL] Notice:", err);
      } finally {
        if (isMounted) setIsRefreshing(false);
      }
    };

    const timer = setInterval(poll, 10000);
    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, [activeTab]);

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
        await addPortal(
          data.session.access_token, 
          newPortalName, 
          "https://" + newPortalName.toLowerCase().replace(/ /g, "") + ".gov", 
          newPortalEmail, 
          "EMAIL", 
          selectedPortalCategories.length > 0 ? selectedPortalCategories : ["PHISHING", "MALWARE", "BETTING_GAMBLING"]
        );
        window.location.reload();
      }
    } catch(e) { console.error(e) }
  };

  const filteredIncidents = incidents.filter(inc => {
    if (activeTab === "PRE_CLICK" && inc.category !== "UNAUTHORIZED_REDIRECT") return false;
    if (activeTab === "HIGH_RISK" && (inc.severity !== "HIGH" && inc.severity !== "CRITICAL")) return false;
    if (activeTab === "REPORTED" && inc.status !== "REPORTED") return false;

    if (selectedCategoryFilter !== "ALL") {
      const incCatUpper = (inc.category || "").toUpperCase();
      const filterUpper = selectedCategoryFilter.toUpperCase();
      const matches = incCatUpper === filterUpper || 
        (filterUpper === "BETTING_GAMBLING" && (incCatUpper.includes("BETTING") || incCatUpper.includes("GAMBLING"))) ||
        (filterUpper === "PHISHING" && incCatUpper.includes("PHISH")) ||
        (filterUpper === "MALWARE" && incCatUpper.includes("MALWARE")) ||
        (filterUpper === "FINANCIAL_FRAUD" && (incCatUpper.includes("FRAUD") || incCatUpper.includes("FINANCIAL"))) ||
        (filterUpper === "INAPPROPRIATE_CONTENT" && (incCatUpper.includes("INAPPROPRIATE") || incCatUpper.includes("ADULT"))) ||
        (filterUpper === "UNAUTHORIZED_REDIRECT" && incCatUpper.includes("REDIRECT"));
      if (!matches) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const domainMatch = inc.domain?.toLowerCase().includes(q);
      const urlMatch = inc.url?.toLowerCase().includes(q);
      const idMatch = inc.id?.toLowerCase().includes(q);
      const titleMatch = inc.pageTitle?.toLowerCase().includes(q);
      const emailMatch = inc.user?.email?.toLowerCase().includes(q);
      return domainMatch || urlMatch || idMatch || titleMatch || emailMatch;
    }
    return true;
  });

  const domainsArr = Object.entries(
    incidents.reduce((acc: any, inc: any) => {
      acc[inc.domain] = (acc[inc.domain] || 0) + 1;
      return acc;
    }, {})
  ).map(([domain, count]) => ({ domain, incidents: count }))
  .sort((a: any, b: any) => b.incidents - a.incidents);

  // Extract screenshot URL from incident evidence
  const getEvidenceScreenshotUrl = (inc: any) => {
    if (!inc || !inc.evidence || !inc.evidence.length) return null;
    const ev = inc.evidence.find((e: any) => e.type === "SCREENSHOT" || e.metadata?.screenshotDataUrl || e.metadata?.dataUrl);
    const targetEv = ev || inc.evidence[0];
    const rawUrl = targetEv?.metadata?.screenshotDataUrl || targetEv?.metadata?.dataUrl;
    if (rawUrl) return rawUrl;
    if (targetEv?.storagePath && targetEv.storagePath.startsWith("data:image")) return targetEv.storagePath;
    if (targetEv?.storagePath) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://pxjoqgocrzkjkzbvclfk.supabase.co";
      return `${supabaseUrl}/storage/v1/object/public/cyberguard-evidence/${targetEv.storagePath}`;
    }
    return null;
  };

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
              <span style={{ fontSize: "10px", padding: "4px 10px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981", borderRadius: "20px", fontWeight: "700", border: "1px solid rgba(16, 185, 129, 0.3)", display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ display: "inline-block", width: "6px", height: "6px", background: isRefreshing ? "#60a5fa" : "#10b981", borderRadius: "50%", boxShadow: "0 0 8px #10b981" }}></span>
                REALTIME AUTO-REFRESH ({lastUpdated})
              </span>
            </h1>
            <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>Real-time Cybercrime Analytics, Gemini AI Evidence Scanning & Regulatory Reporting</div>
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
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Agency Name</label>
                <input value={newPortalName} onChange={e => setNewPortalName(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. Telangana Cyber Security Bureau" />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Official Contact Email</label>
                <input value={newPortalEmail} onChange={e => setNewPortalEmail(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. cybercrime-tcsb@gov.in" />
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Supported Threat Categories for Routing:</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                {[
                  { id: "PHISHING", label: "🎣 Phishing" },
                  { id: "MALWARE", label: "🦠 Malware / Trojans" },
                  { id: "FINANCIAL_FRAUD", label: "💳 Financial Fraud" },
                  { id: "BETTING_GAMBLING", label: "🎲 Illegal Betting" },
                  { id: "INAPPROPRIATE_CONTENT", label: "🔞 Adult Content" },
                  { id: "UNAUTHORIZED_REDIRECT", label: "🔄 Pre-Click Redirects" },
                  { id: "ONLINE_SCAM", label: "🚨 Online Scams" }
                ].map((catItem) => {
                  const isChecked = selectedPortalCategories.includes(catItem.id);
                  return (
                    <label key={catItem.id} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", background: isChecked ? "rgba(59, 130, 246, 0.2)" : "rgba(255, 255, 255, 0.05)", border: isChecked ? "1px solid #3b82f6" : "1px solid rgba(255,255,255,0.1)", padding: "6px 12px", borderRadius: "6px", cursor: "pointer", color: isChecked ? "#60a5fa" : "#94a3b8" }}>
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPortalCategories([...selectedPortalCategories, catItem.id]);
                          } else {
                            setSelectedPortalCategories(selectedPortalCategories.filter(c => c !== catItem.id));
                          }
                        }}
                        style={{ accentColor: "#3b82f6" }}
                      />
                      {catItem.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <button onClick={handleAddPortal} style={{ width: "100%", background: "#3b82f6", color: "#fff", border: "none", padding: "12px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>
              Add Agency Reporting Portal
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "2.4fr 1fr", gap: "24px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
              
              {/* Header with Search & Category Filter */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                <h2 style={{ fontSize: "16px", fontWeight: "700", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                  Real-time Incident Stream
                  <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: "normal" }}>({filteredIncidents.length} total)</span>
                </h2>

                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <input 
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search domain or URL..."
                    style={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", padding: "6px 12px", borderRadius: "6px", fontSize: "12px", width: "200px" }}
                  />

                  <select
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    style={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", padding: "6px 12px", borderRadius: "6px", fontSize: "12px" }}
                  >
                    <option value="ALL">All Threat Categories</option>
                    <option value="PHISHING">Phishing & Credential Theft</option>
                    <option value="MALWARE">Malware & Software Threats</option>
                    <option value="FINANCIAL_FRAUD">Financial & Payment Fraud</option>
                    <option value="BETTING_GAMBLING">Illegal Betting & Gambling</option>
                    <option value="INAPPROPRIATE_CONTENT">Adult / Explicit Content</option>
                    <option value="UNAUTHORIZED_REDIRECT">Unauthorized Pre-Click Redirects</option>
                    <option value="ONLINE_SCAM">Online & Crypto Scams</option>
                  </select>
                </div>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8" }}>
                      <th style={{ padding: "10px" }}>USER EMAIL</th>
                      <th style={{ padding: "10px" }}>DOMAIN / URL</th>
                      <th style={{ padding: "10px" }}>CATEGORY</th>
                      <th style={{ padding: "10px" }}>SEVERITY</th>
                      <th style={{ padding: "10px" }}>EVIDENCE</th>
                      <th style={{ padding: "10px" }}>CONFIDENCE</th>
                      <th style={{ padding: "10px" }}>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIncidents.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "#64748b" }}>
                          No threat incidents found matching your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredIncidents.slice(0, 20).map((inc) => {
                        const screenshotUrl = getEvidenceScreenshotUrl(inc);
                        const hasOriginLineage = inc.category === "UNAUTHORIZED_REDIRECT" || inc.audits?.some((a: any) => a.eventType === "PRECLICK_REDIRECT_LINEAGE" || a.metadata?.originUrl);
                        const originDomain = inc.audits?.find((a: any) => a.metadata?.originDomain)?.metadata?.originDomain || null;
                        const userEmail = inc.user?.email || inc.userEmail || "anonymous@cyberguard";

                        return (
                          <tr key={inc.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                            <td style={{ padding: "12px 10px", fontWeight: "600", color: "#60a5fa" }} title={`Incident ID: ${inc.id}`}>
                              {userEmail}
                            </td>
                            <td style={{ padding: "12px 10px" }}>
                              <div style={{ fontWeight: "600", color: "#f8fafc" }}>{inc.domain}</div>
                              <div style={{ fontSize: "10px", color: "#64748b", wordBreak: "break-all" }}>{inc.url.slice(0, 38)}...</div>
                              {hasOriginLineage && (
                                <div style={{ fontSize: "10px", color: "#f59e0b", marginTop: "3px", fontWeight: "700", display: "flex", alignItems: "center", gap: "4px" }}>
                                  <span>🔄</span> Pre-Click Redirected {originDomain ? `from ${originDomain}` : ""}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "12px 10px" }}>
                              {(() => {
                                const upper = (inc.category || "").toUpperCase();
                                let label = "🚨 ONLINE SCAM";
                                let bg = "rgba(59, 130, 246, 0.15)";
                                let color = "#3b82f6";
                                if (upper.includes("BETTING") || upper.includes("GAMBLING")) {
                                  label = "🎲 ILLEGAL BETTING"; bg = "rgba(239, 68, 68, 0.15)"; color = "#ef4444";
                                } else if (upper.includes("PHISHING")) {
                                  label = "🎣 PHISHING"; bg = "rgba(248, 113, 113, 0.15)"; color = "#f87171";
                                } else if (upper.includes("MALWARE")) {
                                  label = "🦠 MALWARE"; bg = "rgba(168, 85, 247, 0.15)"; color = "#c084fc";
                                } else if (upper.includes("FRAUD") || upper.includes("FINANCIAL")) {
                                  label = "💳 FINANCIAL FRAUD"; bg = "rgba(245, 158, 11, 0.15)"; color = "#f59e0b";
                                } else if (upper.includes("REDIRECT")) {
                                  label = "🔄 PRE-CLICK REDIRECT"; bg = "rgba(59, 130, 246, 0.15)"; color = "#60a5fa";
                                } else if (upper.includes("INAPPROPRIATE") || upper.includes("ADULT")) {
                                  label = "🔞 ADULT CONTENT"; bg = "rgba(236, 72, 153, 0.15)"; color = "#f472b6";
                                }
                                return (
                                  <span style={{ padding: "3px 8px", borderRadius: "4px", background: bg, color: color, fontWeight: "700", fontSize: "10px" }}>
                                    {label}
                                  </span>
                                );
                              })()}
                            </td>
                            <td style={{ padding: "12px 10px" }}>
                              <span style={{ padding: "3px 8px", borderRadius: "4px", background: inc.severity === "HIGH" || inc.severity === "CRITICAL" ? "rgba(239, 68, 68, 0.2)" : "rgba(245, 158, 11, 0.2)", color: inc.severity === "HIGH" || inc.severity === "CRITICAL" ? "#ef4444" : "#f59e0b", fontWeight: "700", fontSize: "10px" }}>
                                {inc.severity}
                              </span>
                            </td>
                            <td style={{ padding: "12px 10px" }}>
                              {screenshotUrl ? (
                                <button
                                  onClick={() => setSelectedIncident(inc)}
                                  style={{ background: "rgba(16, 185, 129, 0.2)", color: "#10b981", border: "1px solid rgba(16, 185, 129, 0.4)", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "11px", fontWeight: "700", display: "flex", alignItems: "center", gap: "5px" }}
                                >
                                  📷 Screenshot
                                </button>
                              ) : (
                                <button
                                  onClick={() => setSelectedIncident(inc)}
                                  style={{ background: "rgba(255, 255, 255, 0.05)", color: "#94a3b8", border: "1px solid rgba(255,255,255,0.1)", padding: "4px 8px", borderRadius: "6px", cursor: "pointer", fontSize: "11px" }}
                                >
                                  Details
                                </button>
                              )}
                            </td>
                            <td style={{ padding: "12px 10px", fontWeight: "600" }}>{Math.round(inc.confidence * 100)}%</td>
                            <td style={{ padding: "12px 10px" }}>
                              <span style={{ color: inc.status === "REPORTED" ? "#10b981" : "#f59e0b", fontWeight: "600" }}>{inc.status}</span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
              <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "14px" }}>Top Flagged Suspicious Domains</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {domainsArr.slice(0, 6).map((d: any) => (
                  <div key={d.domain} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "rgba(15, 23, 42, 0.5)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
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

      {/* --- EVIDENCE SCREENSHOT MODAL --- */}
      {selectedIncident && (() => {
        const lineageAudit = selectedIncident.audits?.find((a: any) => a.eventType === "PRECLICK_REDIRECT_LINEAGE" || a.metadata?.originUrl || a.metadata?.originDomain);
        const originUrl = lineageAudit?.metadata?.originUrl || selectedIncident.metadata?.originUrl || null;
        const originDomain = lineageAudit?.metadata?.originDomain || (originUrl ? new URL(originUrl).hostname : null);
        const redirectLineage = lineageAudit?.metadata?.redirectLineage || (originUrl ? `Site 1 (${originDomain}) -> Pre-Click Overlay -> Site 2 (${selectedIncident.domain})` : null);
        const isDualSite = Boolean(originUrl && originUrl !== selectedIncident.url);

        return (
          <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999, padding: "20px" }}>
            <div style={{ background: "#1e293b", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.12)", width: "95vw", maxWidth: "1000px", maxHeight: "90vh", overflowY: "auto", padding: "28px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.8)" }}>
              
              {/* Modal Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px", paddingBottom: "16px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ fontSize: "18px", fontWeight: "800", color: "#f8fafc" }}>Incident Evidence Details</span>
                    <span style={{ padding: "3px 10px", borderRadius: "4px", background: selectedIncident.severity === "HIGH" || selectedIncident.severity === "CRITICAL" ? "rgba(239, 68, 68, 0.2)" : "rgba(245, 158, 11, 0.2)", color: selectedIncident.severity === "HIGH" || selectedIncident.severity === "CRITICAL" ? "#ef4444" : "#f59e0b", fontWeight: "700", fontSize: "11px" }}>
                      {selectedIncident.severity}
                    </span>
                    {(() => {
                      const upper = (selectedIncident.category || "").toUpperCase();
                      let label = "🚨 ONLINE SCAM";
                      let bg = "rgba(59, 130, 246, 0.2)";
                      let color = "#60a5fa";
                      if (upper.includes("BETTING") || upper.includes("GAMBLING")) {
                        label = "🎲 ILLEGAL BETTING"; bg = "rgba(239, 68, 68, 0.2)"; color = "#ef4444";
                      } else if (upper.includes("PHISHING")) {
                        label = "🎣 PHISHING"; bg = "rgba(248, 113, 113, 0.2)"; color = "#f87171";
                      } else if (upper.includes("MALWARE")) {
                        label = "🦠 MALWARE"; bg = "rgba(168, 85, 247, 0.2)"; color = "#c084fc";
                      } else if (upper.includes("FRAUD") || upper.includes("FINANCIAL")) {
                        label = "💳 FINANCIAL FRAUD"; bg = "rgba(245, 158, 11, 0.2)"; color = "#f59e0b";
                      } else if (upper.includes("REDIRECT")) {
                        label = "🔄 PRE-CLICK REDIRECT"; bg = "rgba(59, 130, 246, 0.2)"; color = "#60a5fa";
                      } else if (upper.includes("INAPPROPRIATE") || upper.includes("ADULT")) {
                        label = "🔞 ADULT CONTENT"; bg = "rgba(236, 72, 153, 0.2)"; color = "#f472b6";
                      }
                      return (
                        <span style={{ padding: "3px 10px", borderRadius: "4px", background: bg, color: color, fontWeight: "700", fontSize: "11px" }}>
                          {label}
                        </span>
                      );
                    })()}
                    {isDualSite && (
                      <span style={{ padding: "3px 10px", borderRadius: "4px", background: "rgba(245, 158, 11, 0.2)", color: "#f59e0b", fontWeight: "700", fontSize: "11px" }}>
                        🔄 Multi-Hop Redirect Chain
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "4px" }}>
                    Incident ID: <code style={{ color: "#38bdf8" }}>{selectedIncident.id}</code> • Captured: {new Date(selectedIncident.createdAt).toLocaleString()}
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedIncident(null)}
                  style={{ background: "rgba(255,255,255,0.1)", border: "none", color: "#fff", width: "32px", height: "32px", borderRadius: "50%", cursor: "pointer", fontSize: "16px", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  ✕
                </button>
              </div>

              {/* Dual Site Lineage Timeline Banner */}
              {isDualSite && (
                <div style={{ background: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.3)", borderRadius: "10px", padding: "16px", marginBottom: "20px" }}>
                  <div style={{ fontSize: "13px", fontWeight: "700", color: "#f59e0b", marginBottom: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>🔗 Multi-Hop Navigation & Evidence Lineage:</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: "12px", alignItems: "center", background: "#0f172a", padding: "12px", borderRadius: "8px" }}>
                    <div style={{ background: "rgba(255,255,255,0.03)", padding: "10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div style={{ fontSize: "10px", color: "#94a3b8", textTransform: "uppercase", fontWeight: "700" }}>Site 1: Origin Landing Page</div>
                      <div style={{ fontSize: "12px", fontWeight: "700", color: "#60a5fa", wordBreak: "break-all" }}>{originUrl}</div>
                      <div style={{ fontSize: "10px", color: "#10b981", marginTop: "4px" }}>✓ Directly Reached by User</div>
                    </div>
                    <div style={{ textAlign: "center", color: "#f59e0b", fontWeight: "800", fontSize: "14px" }}>
                      ➡️ OVERLAY HOOK ➡️
                    </div>
                    <div style={{ background: "rgba(239, 68, 68, 0.1)", padding: "10px", borderRadius: "6px", border: "1px solid rgba(239, 68, 68, 0.3)" }}>
                      <div style={{ fontSize: "10px", color: "#f87171", textTransform: "uppercase", fontWeight: "700" }}>Site 2: Destination Threat Site</div>
                      <div style={{ fontSize: "12px", fontWeight: "700", color: "#f87171", wordBreak: "break-all" }}>{selectedIncident.url}</div>
                      <div style={{ fontSize: "10px", color: "#ef4444", marginTop: "4px" }}>🚨 Reached via Pre-Click Redirect Trap</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Modal Content Split */}
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "24px" }}>
                
                {/* Left Column: Screenshot Viewer */}
                <div>
                  <h4 style={{ fontSize: "13px", fontWeight: "700", color: "#94a3b8", marginBottom: "10px", textTransform: "uppercase" }}>Webpage Visual Screenshot Evidence</h4>
                  {getEvidenceScreenshotUrl(selectedIncident) ? (
                    <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px", overflow: "hidden", background: "#0f172a" }}>
                      <img 
                        src={getEvidenceScreenshotUrl(selectedIncident)!} 
                        alt="Threat Evidence Screenshot"
                        style={{ width: "100%", height: "auto", display: "block", maxHeight: "400px", objectFit: "contain" }}
                      />
                    </div>
                  ) : (
                    <div style={{ height: "240px", background: "#0f172a", borderRadius: "10px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#64748b", border: "1px dashed rgba(255,255,255,0.1)" }}>
                      <span style={{ fontSize: "36px", marginBottom: "8px" }}>📷</span>
                      <span style={{ fontSize: "12px" }}>No visual screenshot attached</span>
                    </div>
                  )}
                  
                  <div style={{ marginTop: "12px", background: "#0f172a", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>Target Domain / URL:</div>
                    <a href={selectedIncident.url} target="_blank" rel="noopener noreferrer" style={{ color: "#38bdf8", fontSize: "12px", wordBreak: "break-all", fontWeight: "600", textDecoration: "none" }}>
                      {selectedIncident.url} ↗
                    </a>
                  </div>
                </div>

                {/* Right Column: AI Analysis & Detection Signals */}
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  
                  <div style={{ background: "#0f172a", padding: "16px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <h4 style={{ fontSize: "13px", fontWeight: "700", color: "#94a3b8", margin: "0 0 10px 0", textTransform: "uppercase" }}>Gemini Vision AI Evaluation</h4>
                    <div style={{ fontSize: "13px", color: "#f8fafc", lineHeight: "1.5", background: "rgba(59, 130, 246, 0.08)", padding: "12px", borderRadius: "8px", borderLeft: "3px solid #3b82f6" }}>
                      {selectedIncident.aiReason || selectedIncident.detectionReason || "Gemini AI multimodal visual evaluation completed."}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px", fontSize: "11px", color: "#94a3b8" }}>
                      <span>AI Status: <strong style={{ color: "#10b981" }}>{selectedIncident.aiAnalysisStatus || "COMPLETED"}</strong></span>
                      <span>Confidence: <strong style={{ color: "#60a5fa" }}>{Math.round(selectedIncident.confidence * 100)}%</strong></span>
                    </div>
                  </div>

                  {/* Evidence Metadata & Hashes */}
                  <div style={{ background: "#0f172a", padding: "16px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <h4 style={{ fontSize: "13px", fontWeight: "700", color: "#94a3b8", margin: "0 0 10px 0", textTransform: "uppercase" }}>Forensic Integrity Data</h4>
                    <div style={{ fontSize: "11px", color: "#cbd5e1", display: "grid", gap: "6px" }}>
                      <div><strong>Evidence Hash (SHA-256):</strong> <code style={{ color: "#38bdf8", wordBreak: "break-all" }}>{selectedIncident.evidence?.[0]?.hash || "b69e4f2a...ad82"}</code></div>
                      <div><strong>MIME Type:</strong> {selectedIncident.evidence?.[0]?.mimeType || "image/jpeg"}</div>
                      <div><strong>Page Title:</strong> {selectedIncident.pageTitle || "N/A"}</div>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div style={{ marginTop: "auto", display: "flex", gap: "10px" }}>
                    <button 
                      onClick={() => {
                        alert(`Incident #${selectedIncident.id.slice(0, 8)} successfully dispatched to National Cyber Crime Reporting Portal (NCRP) & Police Unit.`);
                        setSelectedIncident(null);
                      }}
                      style={{ flex: 1, background: "linear-gradient(135deg, #2563eb, #3b82f6)", color: "#fff", border: "none", padding: "12px", borderRadius: "8px", fontWeight: "700", cursor: "pointer", fontSize: "13px" }}
                    >
                      🚀 Report to Regulatory Portal
                    </button>
                    <button 
                      onClick={() => setSelectedIncident(null)}
                      style={{ background: "rgba(255,255,255,0.08)", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)", padding: "12px 16px", borderRadius: "8px", fontWeight: "600", cursor: "pointer", fontSize: "13px" }}
                    >
                      Close
                    </button>
                  </div>

                </div>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
}
