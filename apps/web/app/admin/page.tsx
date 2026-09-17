"use client";

import { useEffect, useState } from "react";
import AdminClientView from "./admin-client";
import { supabaseBrowser } from "@/lib/supabase";
import { fetchAdminData } from "./actions";

export default function AdminIntelligencePortal() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const client = supabaseBrowser();

    async function loadData(accessToken: string) {
      if (!mounted) return;
      try {
        const adminData = await fetchAdminData(accessToken);
        if (adminData.serverError) {
          if (mounted) setError(adminData.serverError);
          return;
        }
        if (mounted) setData(adminData);
      } catch (err: any) {
        if (mounted) setError(err.message || "Failed to verify Google access.");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    // Initial check
    client.auth.getSession().then((res: any) => {
      const { data, error } = res;
      const session = data?.session;
      if (error || !session) {
        if (mounted) setLoading(false);
        return;
      }
      if (mounted) {
        setSession(session);
        loadData(session.access_token);
      }
    });
    
    // Listen for auth changes
    const { data: authListener } = client.auth.onAuthStateChange((event: any, newSession: any) => {
      if (!mounted) return;
      setSession(newSession);
      
      if (newSession) {
        setLoading(true);
        loadData(newSession.access_token);
      } else {
        setLoading(false);
      }
    });
    
    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleGoogleLogin = async () => {
    await supabaseBrowser().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/admin`,
        queryParams: {
          prompt: 'select_account'
        }
      }
    });
  };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#0f172a" }}>
        <div style={{ 
          width: "48px", height: "48px", 
          border: "4px solid rgba(255, 255, 255, 0.1)", 
          borderTopColor: "#3b82f6", 
          borderRadius: "50%", 
          animation: "spin 1s linear infinite" 
        }} />
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!session || error) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#0f172a", fontFamily: "system-ui, -apple-system, sans-serif", position: "relative" }}>
        
        {/* Back Button */}
        <a 
          href="/" 
          style={{ 
            position: "absolute", 
            top: "24px", 
            left: "24px", 
            display: "flex", 
            alignItems: "center", 
            gap: "8px", 
            color: "#94a3b8", 
            textDecoration: "none", 
            fontSize: "14px", 
            fontWeight: "600", 
            transition: "color 0.2s" 
          }}
          onMouseOver={(e) => e.currentTarget.style.color = "#f8fafc"}
          onMouseOut={(e) => e.currentTarget.style.color = "#94a3b8"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
          Back to Home
        </a>

        <div style={{ 
          backgroundColor: "#1e293b", 
          padding: "40px", 
          borderRadius: "16px", 
          border: "1px solid rgba(255, 255, 255, 0.1)", 
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)",
          maxWidth: "400px", 
          width: "100%", 
          textAlign: "center" 
        }}>
          <div style={{ marginBottom: "24px", display: "flex", justifyContent: "center" }}>
            <div style={{ 
              width: "64px", height: "64px", 
              backgroundColor: "rgba(59, 130, 246, 0.1)", 
              borderRadius: "50%", 
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 20px rgba(59, 130, 246, 0.2)"
            }}>
              <span style={{ fontSize: "32px" }}>🛡️</span>
            </div>
          </div>
          
          <h2 style={{ fontSize: "24px", fontWeight: "bold", color: "#f8fafc", marginBottom: "8px", margin: "0 0 8px 0" }}>
            CyberGuard Admin
          </h2>
          
          <p style={{ color: "#94a3b8", marginBottom: "32px", fontSize: "14px", lineHeight: "1.5" }}>
            This intelligence portal requires Google verification to access sensitive threat data.
          </p>
          
          {error && (
            <div style={{ 
              backgroundColor: "rgba(239, 68, 68, 0.1)", 
              border: "1px solid rgba(239, 68, 68, 0.5)", 
              color: "#ef4444", 
              padding: "12px", 
              borderRadius: "8px", 
              marginBottom: "24px", 
              fontSize: "14px",
              textAlign: "left"
            }}>
              {error}
            </div>
          )}
          
          <button 
            onClick={handleGoogleLogin}
            style={{ 
              width: "100%", 
              display: "flex", alignItems: "center", justifyContent: "center", gap: "12px", 
              backgroundColor: "#ffffff", 
              color: "#0f172a", 
              fontWeight: "600", 
              padding: "14px 20px", 
              borderRadius: "8px", 
              border: "none",
              cursor: "pointer",
              fontSize: "16px",
              transition: "background-color 0.2s"
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = "#f1f5f9"}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = "#ffffff"}
          >
            <svg style={{ width: "20px", height: "20px" }} viewBox="0 0 24 24">
              <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Verify with Google
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <AdminClientView
      initialIncidents={data.initialIncidents}
      initialComplaints={data.initialComplaints}
      initialPortals={data.initialPortals}
      initialUsers={data.initialUsers}
      initialAuditEvents={data.initialAuditEvents}
      totalIncidents={data.totalIncidents}
      preClickCount={data.preClickCount}
      highRiskCount={data.highRiskCount}
      totalComplaints={data.totalComplaints}
    />
  );
}
