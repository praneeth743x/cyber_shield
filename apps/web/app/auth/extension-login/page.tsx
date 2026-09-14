"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function ExtensionLoginContent() {
  const searchParams = useSearchParams();
  const extId = searchParams.get("extId");
  const [status, setStatus] = useState("Waiting for Google Sign-In...");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!extId) {
      setError("Extension ID is missing. Please initiate login from the CyberGuard extension.");
      return;
    }

    // Load Google Identity Services script
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const w = window as any;
      if (w.google) {
        w.google.accounts.id.initialize({
          client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "479547808781-jr9hipqr7l3v63q1q7134pgmh7f9956k.apps.googleusercontent.com",
          callback: handleCredentialResponse,
        });
        w.google.accounts.id.renderButton(
          document.getElementById("google-signin-button"),
          { theme: "outline", size: "large", text: "continue_with" }
        );
      }
    };
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, [extId]);

  const handleCredentialResponse = async (response: any) => {
    setStatus("Authenticating with CyberGuard server...");
    
    try {
      // Decode JWT to get user info locally
      const base64Url = response.credential.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));

      const decoded = JSON.parse(jsonPayload);
      console.log("Decoded Google JWT:", decoded);

      // Sync with our backend
      const res = await fetch("/api/user/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          googleId: decoded.sub,
          email: decoded.email,
          name: decoded.name,
          image: decoded.picture
        })
      });

      const data = await res.json();
      
      if (data.success && data.user) {
        setStatus("Success! Sending credentials to extension...");
        
        // Send message to extension using externally_connectable
        const w = window as any;
        if (w.chrome && w.chrome.runtime && w.chrome.runtime.sendMessage) {
          w.chrome.runtime.sendMessage(
            extId!, 
            { type: "AUTH_SUCCESS", user: data.user },
            (extResponse: any) => {
              if (w.chrome.runtime.lastError) {
                console.error("Extension communication error:", w.chrome.runtime.lastError);
                setStatus("Successfully authenticated! You can now close this tab and return to the extension.");
              } else {
                setStatus("Successfully connected! Closing tab...");
                setTimeout(() => window.close(), 1500);
              }
            }
          );
        } else {
          setStatus("Successfully authenticated! You can now close this tab and return to the extension.");
        }
      } else {
        setError(data.error || "Failed to sync user with backend");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred during authentication.");
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'system-ui, sans-serif', backgroundColor: '#0f172a', color: '#f8fafc' }}>
      <div style={{ background: 'rgba(30, 41, 59, 0.7)', padding: '40px', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '400px' }}>
        <h1 style={{ margin: '0 0 16px 0', fontSize: '24px' }}>CyberGuard Connect</h1>
        
        {error ? (
          <div style={{ color: '#ef4444', marginBottom: '20px', padding: '10px', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '6px' }}>
            {error}
          </div>
        ) : (
          <p style={{ color: '#94a3b8', marginBottom: '24px' }}>{status}</p>
        )}

        <div id="google-signin-button" style={{ display: 'flex', justifyContent: 'center', minHeight: '44px' }}></div>
      </div>
    </div>
  );
}

export default function ExtensionLogin() {
  return (
    <Suspense fallback={<div style={{ color: '#fff', textAlign: 'center', marginTop: '20vh', fontFamily: 'system-ui' }}>Loading...</div>}>
      <ExtensionLoginContent />
    </Suspense>
  );
}
