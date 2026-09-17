import React, { useMemo } from 'react';
import {
  PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

export function AnalyticsView({ incidents, totalIncidents, highRiskCount, totalComplaints }: any) {
  const { detectedSites, reportedSites, categoryData, overviewData } = useMemo(() => {
    const siteCount: Record<string, number> = {};
    const reportedSiteCount: Record<string, number> = {};
    const catCount: Record<string, number> = {};

    incidents.forEach((inc: any) => {
      const domain = inc.domain || "Unknown";
      siteCount[domain] = (siteCount[domain] || 0) + 1;
      
      const cat = (inc.session?.category || "Unknown").replace(/_/g, " ");
      catCount[cat] = (catCount[cat] || 0) + 1;

      if (inc.status === "REPORTED") {
        reportedSiteCount[domain] = (reportedSiteCount[domain] || 0) + 1;
      }
    });

    const detectedSitesArr = Object.keys(siteCount).map(name => ({ name, count: siteCount[name] }))
      .sort((a, b) => b.count - a.count).slice(0, 5);
      
    const reportedSitesArr = Object.keys(reportedSiteCount).map(name => ({ name, count: reportedSiteCount[name] }))
      .sort((a, b) => b.count - a.count).slice(0, 5);
      
    const catArr = Object.keys(catCount).map(name => ({ name, value: catCount[name] }));

    const overviewArr = [
      { name: "Total Detections", value: totalIncidents, fill: "#3b82f6" },
      { name: "High Risk Threats", value: highRiskCount, fill: "#ef4444" },
      { name: "User Reported", value: totalComplaints, fill: "#10b981" }
    ];

    return { detectedSites: detectedSitesArr, reportedSites: reportedSitesArr, categoryData: catArr, overviewData: overviewArr };
  }, [incidents, totalIncidents, highRiskCount, totalComplaints]);

  return (
    <div style={{ animation: "fadeIn 0.4s ease-out", display: "flex", flexDirection: "column", gap: "16px", paddingBottom: "24px" }}>
      
      {/* KPI METRIC CARDS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
        <div style={{ background: "linear-gradient(145deg, rgba(30,41,59,0.8), rgba(15,23,42,0.8))", padding: "16px", borderRadius: "12px", border: "1px solid rgba(59,130,246,0.3)", boxShadow: "0 4px 15px -5px rgba(59,130,246,0.15)" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: "700", letterSpacing: "0.05em", display: "flex", justifyContent: "space-between" }}>
            TOTAL PRE CLICK DETECTIONS
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
          </div>
          <div style={{ fontSize: "32px", fontWeight: "800", marginTop: "8px", color: "#3b82f6", textShadow: "0 0 15px rgba(59,130,246,0.4)" }}>{totalIncidents}</div>
        </div>
        
        <div style={{ background: "linear-gradient(145deg, rgba(30,41,59,0.8), rgba(15,23,42,0.8))", padding: "16px", borderRadius: "12px", border: "1px solid rgba(239,68,68,0.3)", boxShadow: "0 4px 15px -5px rgba(239,68,68,0.15)" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: "700", letterSpacing: "0.05em", display: "flex", justifyContent: "space-between" }}>
            HIGH RISK THREATS
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          </div>
          <div style={{ fontSize: "32px", fontWeight: "800", marginTop: "8px", color: "#ef4444", textShadow: "0 0 15px rgba(239,68,68,0.4)" }}>{highRiskCount}</div>
        </div>

        <div style={{ background: "linear-gradient(145deg, rgba(30,41,59,0.8), rgba(15,23,42,0.8))", padding: "16px", borderRadius: "12px", border: "1px solid rgba(16,185,129,0.3)", boxShadow: "0 4px 15px -5px rgba(16,185,129,0.15)" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: "700", letterSpacing: "0.05em", display: "flex", justifyContent: "space-between" }}>
            TOTAL REPORTED THREATS
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          </div>
          <div style={{ fontSize: "32px", fontWeight: "800", marginTop: "8px", color: "#10b981", textShadow: "0 0 15px rgba(16,185,129,0.4)" }}>{totalComplaints}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
        
        {/* OVERVIEW BAR CHART */}
        <div style={{ background: "rgba(15,23,42,0.6)", padding: "16px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          <h3 style={{ fontSize: "14px", color: "#f8fafc", marginBottom: "16px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#f59e0b" }}></span>
            Platform Analytics Overview
          </h3>
          <div style={{ width: "100%", height: "200px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overviewData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tick={{ fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tick={{ fill: "#cbd5e1" }} axisLine={false} tickLine={false} />
                <RechartsTooltip cursor={{ fill: "rgba(255,255,255,0.03)" }} contentStyle={{ backgroundColor: "rgba(15,23,42,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "#fff", backdropFilter: "blur(4px)" }} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} animationDuration={1500} animationEasing="ease-out" barSize={36}>
                  {overviewData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* THREAT CATEGORIES PIE CHART */}
        <div style={{ background: "rgba(15,23,42,0.6)", padding: "16px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          <h3 style={{ fontSize: "14px", color: "#f8fafc", marginBottom: "16px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#8b5cf6" }}></span>
            Threat Vector Distribution
          </h3>
          <div style={{ width: "100%", height: "200px", display: "flex" }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={4} dataKey="value" animationDuration={1800} animationEasing="ease-out" stroke="none">
                  {categoryData.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} style={{ filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.3))", cursor: "pointer" }} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={{ backgroundColor: "rgba(15,23,42,0.9)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "#fff" }} itemStyle={{ fontWeight: "600", fontSize: "12px" }} />
                <Legend verticalAlign="middle" align="right" layout="vertical" iconType="circle" wrapperStyle={{ fontSize: "11px", fontWeight: "500", color: "#cbd5e1" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* MOST DETECTED DOMAINS BAR CHART */}
        <div style={{ background: "rgba(15,23,42,0.6)", padding: "16px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          <h3 style={{ fontSize: "14px", color: "#f8fafc", marginBottom: "16px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#3b82f6" }}></span>
            Most Detected Domains
          </h3>
          <div style={{ width: "100%", height: "200px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={detectedSites} layout="vertical" margin={{ top: 5, right: 10, left: 30, bottom: 5 }}>
                <defs>
                  <linearGradient id="colorDetectedSmall" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.9}/>
                    <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.9}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" stroke="#64748b" tick={{ fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" width={100} stroke="#94a3b8" fontSize={11} fontWeight="500" tick={{ fill: "#cbd5e1" }} axisLine={false} tickLine={false} />
                <RechartsTooltip cursor={{ fill: "rgba(255,255,255,0.03)" }} contentStyle={{ backgroundColor: "rgba(15,23,42,0.9)", border: "1px solid rgba(59,130,246,0.3)", borderRadius: "8px", color: "#fff" }} />
                <Bar dataKey="count" fill="url(#colorDetectedSmall)" radius={[0, 4, 4, 0]} animationDuration={1500} animationEasing="ease-out" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        
        {/* TOP REPORTED ENTITIES BAR CHART */}
        <div style={{ background: "rgba(15,23,42,0.6)", padding: "16px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          <h3 style={{ fontSize: "14px", color: "#f8fafc", marginBottom: "16px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#10b981" }}></span>
            Top Reported Entities
          </h3>
          <div style={{ width: "100%", height: "200px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportedSites} layout="vertical" margin={{ top: 5, right: 10, left: 30, bottom: 5 }}>
                <defs>
                  <linearGradient id="colorReportedSmall" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.9}/>
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.9}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" stroke="#64748b" tick={{ fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" width={100} stroke="#94a3b8" fontSize={11} fontWeight="500" tick={{ fill: "#cbd5e1" }} axisLine={false} tickLine={false} />
                <RechartsTooltip cursor={{ fill: "rgba(255,255,255,0.03)" }} contentStyle={{ backgroundColor: "rgba(15,23,42,0.9)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: "8px", color: "#fff" }} />
                <Bar dataKey="count" fill="url(#colorReportedSmall)" radius={[0, 4, 4, 0]} animationDuration={1500} animationEasing="ease-out" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Summary Report */}
        <div style={{ gridColumn: "1 / -1", background: "linear-gradient(135deg, rgba(30,41,59,0.8), rgba(15,23,42,0.9))", padding: "20px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.1)", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 0, left: 0, width: "3px", height: "100%", background: "linear-gradient(to bottom, #3b82f6, #8b5cf6)" }}></div>
          <h3 style={{ fontSize: "16px", color: "#f8fafc", marginBottom: "12px", fontWeight: "700" }}>Executive Intelligence Briefing</h3>
          <p style={{ color: "#cbd5e1", lineHeight: "1.6", fontSize: "13px", margin: 0 }}>
            CyberGuard has proactively neutralized <strong style={{color: "#60a5fa"}}>{totalIncidents}</strong> threats, with <strong style={{color: "#f87171"}}>{highRiskCount}</strong> classified as critical. 
            Citizen escalation led to <strong style={{color: "#34d399"}}>{totalComplaints}</strong> validated reports sent to authorities.
            {detectedSites.length > 0 && <span style={{ display: "block", marginTop: "8px" }}>Most targeted threat vector: <strong style={{color: "#f8fafc"}}>{detectedSites[0].name}</strong> ({detectedSites[0].count} interceptions).</span>}
            {reportedSites.length > 0 && <span> Highest citizen escalation: <strong style={{color: "#f8fafc"}}>{reportedSites[0].name}</strong>.</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
