"use client";

import { useEffect, useState, Suspense, ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";

function ExtensionLoginContent() {
  const searchParams = useSearchParams();
  const extId = searchParams.get("extId");
  
  const [step, setStep] = useState<"GOOGLE_AUTH" | "PROFILE_SETUP" | "SUCCESS">("GOOGLE_AUTH");
  const [status, setStatus] = useState("Waiting for Google Sign-In...");
  const [error, setError] = useState<string | null>(null);

  const [user, setUser] = useState<{ email: string; name?: string; image?: string; sub?: string } | null>(null);

  // Profile Form States
  const [title, setTitle] = useState("Mr.");
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("Male");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("Father");
  const [relativeName, setRelativeName] = useState("");

  const [houseNo, setHouseNo] = useState("");
  const [street, setStreet] = useState("");
  const [colony, setColony] = useState("");
  const [city, setCity] = useState("");
  const [tehsil, setTehsil] = useState("");
  const [stateUT, setStateUT] = useState("");
  const [district, setDistrict] = useState("");
  const [policeStation, setPoliceStation] = useState("");
  const [pincode, setPincode] = useState("");

  const [victimRelation, setVictimRelation] = useState("Self");
  const [nationalIdType, setNationalIdType] = useState("Aadhaar Card");
  const [nationalIdDoc, setNationalIdDoc] = useState<{ fileName: string; fileData: string; sizeBytes: number } | null>(null);
  const [isGmailAuthorized, setIsGmailAuthorized] = useState(true);

  useEffect(() => {
    if (!extId) {
      setError("Extension ID is missing. Please initiate setup from the CyberGuard extension icon.");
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
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, [extId]);

  const handleCredentialResponse = async (response: any) => {
    setStatus("Verifying Google account...");
    
    try {
      const base64Url = response.credential.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));

      const decoded = JSON.parse(jsonPayload);
      const googleUser = {
        sub: decoded.sub,
        email: decoded.email,
        name: decoded.name,
        image: decoded.picture
      };
      
      setUser(googleUser);
      setFullName(decoded.name || "");
      setEmail(decoded.email || ""); // Locked Google verified email

      // Sync user with backend
      await fetch("/api/user/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          googleId: decoded.sub,
          email: decoded.email,
          name: decoded.name,
          image: decoded.picture
        })
      });

      // Move to Step 2: Citizen Profile Setup on the WEB PAGE
      setStep("PROFILE_SETUP");
      setStatus("Google Authentication Verified! Please complete your Citizen Reporting Profile below.");
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred during Google authentication.");
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
    if (!validTypes.includes(file.type)) {
      setError("Invalid National ID format. Permitted: PDF, JPEG, PNG.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("National ID file size exceeds 5MB limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setNationalIdDoc({
        fileName: file.name,
        fileData: reader.result as string,
        sizeBytes: file.size
      });
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError("Full Name is required as per NCRP workflow.");
      return;
    }

    const cleanedMobile = mobileNumber.replace(/\D/g, "");
    if (!cleanedMobile || !/^[6-9]\d{9}$/.test(cleanedMobile)) {
      setError("Please enter a valid 10-digit Indian Mobile Number.");
      return;
    }

    if (!stateUT) {
      setError("Please select your State or Union Territory.");
      return;
    }

    if (pincode && !/^\d{6}$/.test(pincode)) {
      setError("Please enter a valid 6-digit Pincode.");
      return;
    }

    const verifiedEmail = user?.email || email;

    const profilePayload = {
      title,
      fullName: fullName.trim(),
      mobileNumber: cleanedMobile,
      dob,
      gender,
      email: verifiedEmail, // Strictly use verified Google account email
      relationship,
      relativeName: relativeName.trim(),
      houseNo: houseNo.trim(),
      street: street.trim(),
      colony: colony.trim(),
      city: city.trim(),
      tehsil: tehsil.trim(),
      country: "India",
      stateUT,
      district: district.trim(),
      policeStation: policeStation.trim(),
      pincode: pincode.trim(),
      victimRelation,
      nationalIdType,
      nationalIdDoc,
      isOnboarded: true
    };

    setStatus("Saving Citizen Profile & Activating CyberGuard Protection...");

    try {
      // 1. Post profile to backend
      await fetch("/api/user/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profilePayload)
      });

      // 2. Save session for extension retrieval by extId
      if (extId) {
        await fetch("/api/user/extension-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            extId,
            user,
            profile: profilePayload
          })
        });
      }

      // 3. Notify extension via externally_connectable
      const w = window as any;
      if (w.chrome && w.chrome.runtime && w.chrome.runtime.sendMessage && extId) {
        w.chrome.runtime.sendMessage(
          extId,
          {
            type: "ONBOARDING_COMPLETE",
            user,
            profile: profilePayload,
            isOnboarded: true,
            isGmailAuthorized
          },
          (res: any) => {
            console.log("Extension activation response:", res);
          }
        );
      }

      setStep("SUCCESS");
      setStatus("CyberGuard Protection Activated! Closing tab...");
      setTimeout(() => {
        window.close();
      }, 2000);
    } catch (err: any) {
      setError(err.message || "Failed to save Citizen Profile.");
    }
  };

  const statesList = [
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", 
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", 
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", 
    "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", 
    "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", 
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
  ];

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#090d16', color: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif', padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      
      {/* Top Header */}
      <header style={{ maxWidth: '850px', width: '100%', marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', background: 'linear-gradient(135deg, #2563eb, #3b82f6)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', boxShadow: '0 4px 18px rgba(37, 99, 235, 0.4)' }}>
            🛡️
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 800, letterSpacing: '-0.02em', color: '#fff' }}>
              CyberShield Citizen Portal
            </h1>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
              Official National Cyber Crime Reporting (NCRP) Automated Incident Response Setup
            </div>
          </div>
        </div>

        {/* Step Indicator */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', padding: '5px 12px', borderRadius: '20px', background: step === "GOOGLE_AUTH" ? '#2563eb' : 'rgba(16, 185, 129, 0.2)', color: step === "GOOGLE_AUTH" ? '#fff' : '#10b981', fontWeight: 700, border: '1px solid rgba(255,255,255,0.1)' }}>
            {step === "GOOGLE_AUTH" ? "1. Google Auth" : "✓ 1. Google Verified"}
          </span>
          <span style={{ fontSize: '11px', padding: '5px 12px', borderRadius: '20px', background: step === "PROFILE_SETUP" ? '#2563eb' : step === "SUCCESS" ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)', color: step === "PROFILE_SETUP" ? '#fff' : step === "SUCCESS" ? '#10b981' : '#64748b', fontWeight: 700, border: '1px solid rgba(255,255,255,0.1)' }}>
            2. Citizen Profile
          </span>
        </div>
      </header>

      {step === "GOOGLE_AUTH" && (
        <div style={{ background: '#1e293b', padding: '44px 36px', borderRadius: '20px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '460px', width: '100%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.6)' }}>
          <div style={{ width: '64px', height: '64px', background: 'rgba(59, 130, 246, 0.12)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px', margin: '0 auto 20px auto', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
            🔒
          </div>
          <h2 style={{ margin: '0 0 10px 0', fontSize: '24px', fontWeight: 800, color: '#f8fafc' }}>Authentication Required</h2>
          <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: '1.6', marginBottom: '28px' }}>
            To ensure genuine crime reporting and evidence chain of custody, please verify your identity using your official Google account.
          </p>
          
          {error && (
            <div style={{ color: '#ef4444', marginBottom: '20px', padding: '14px', background: 'rgba(239, 68, 68, 0.12)', borderRadius: '10px', fontSize: '13px', border: '1px solid rgba(239, 68, 68, 0.3)', textAlign: 'left' }}>
              ⚠️ {error}
            </div>
          )}

          <div id="google-signin-button" style={{ display: 'flex', justifyContent: 'center', minHeight: '48px' }}></div>
        </div>
      )}

      {step === "PROFILE_SETUP" && (
        <div style={{ maxWidth: '850px', width: '100%' }}>
          
          {/* Top Banner with Google Verified User Badge */}
          <div style={{ background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.15), rgba(16, 185, 129, 0.15))', padding: '20px 24px', borderRadius: '16px', border: '1px solid rgba(59, 130, 246, 0.3)', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {user?.image ? (
                <img src={user.image} alt={user.name || "User"} style={{ width: '44px', height: '44px', borderRadius: '50%', border: '2px solid #3b82f6' }} />
              ) : (
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#3b82f6', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '18px' }}>
                  {user?.name?.[0] || "U"}
                </div>
              )}
              <div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {user?.name || "Verified Citizen"}
                  <span style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', fontSize: '11px', padding: '2px 8px', borderRadius: '12px', fontWeight: 700, border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                    ✓ Google Verified
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#38bdf8', fontWeight: 600, marginTop: '2px' }}>
                  ✉️ {user?.email}
                </div>
              </div>
            </div>

            <div style={{ fontSize: '12px', color: '#94a3b8', background: 'rgba(15, 23, 42, 0.6)', padding: '8px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
              🔒 Email address is locked to your verified Google account
            </div>
          </div>

          {error && (
            <div style={{ color: '#ef4444', marginBottom: '24px', padding: '14px 18px', background: 'rgba(239, 68, 68, 0.12)', borderRadius: '12px', fontSize: '13px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* Card 1: Personal Details */}
            <div style={{ background: '#1e293b', padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 style={{ fontSize: '15px', color: '#60a5fa', margin: '0 0 16px 0', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                👤 1. Personal & Contact Details
              </h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Title</label>
                  <select value={title} onChange={e => setTitle(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="Mr.">Mr.</option>
                    <option value="Mrs.">Mrs.</option>
                    <option value="Ms.">Ms.</option>
                    <option value="Dr.">Dr.</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Full Name (as per Govt ID) *</label>
                  <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} required placeholder="Enter full legal name" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
                    Verified Email Address <span style={{ color: '#10b981', fontSize: '11px' }}>(🔒 Locked)</span>
                  </label>
                  <input 
                    type="email" 
                    value={user?.email || email} 
                    readOnly 
                    disabled
                    style={{ width: '100%', padding: '11px', borderRadius: '8px', background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(56, 189, 248, 0.3)', color: '#38bdf8', fontSize: '13px', cursor: 'not-allowed', fontWeight: 600 }} 
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>10-Digit Indian Mobile *</label>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{ padding: '11px 10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '8px 0 0 8px', fontSize: '13px', color: '#94a3b8' }}>+91</span>
                    <input type="tel" value={mobileNumber} onChange={e => setMobileNumber(e.target.value)} required placeholder="9876543210" style={{ width: '100%', padding: '11px', borderRadius: '0 8px 8px 0', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Date of Birth</label>
                  <input type="date" value={dob} onChange={e => setDob(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Gender</label>
                  <select value={gender} onChange={e => setGender(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Card 2: Relative Information */}
            <div style={{ background: '#1e293b', padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 style={{ fontSize: '15px', color: '#60a5fa', margin: '0 0 16px 0', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                👨‍👩‍👧 2. Relative Details (NCR Protocol)
              </h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Relative Type</label>
                  <select value={relationship} onChange={e => setRelationship(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Spouse">Spouse</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Relative Full Name</label>
                  <input type="text" value={relativeName} onChange={e => setRelativeName(e.target.value)} placeholder="Father/Mother/Spouse full name" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
              </div>
            </div>

            {/* Card 3: Present Residential Address */}
            <div style={{ background: '#1e293b', padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 style={{ fontSize: '15px', color: '#60a5fa', margin: '0 0 16px 0', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                🏠 3. Official Residential Address
              </h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>House / Flat No.</label>
                  <input type="text" value={houseNo} onChange={e => setHouseNo(e.target.value)} placeholder="e.g. Flat 302, Cyber Heights" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Street Name</label>
                  <input type="text" value={street} onChange={e => setStreet(e.target.value)} placeholder="e.g. Main Road, Sector 4" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Colony / Area</label>
                  <input type="text" value={colony} onChange={e => setColony(e.target.value)} placeholder="e.g. HITECH City" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>City / Town</label>
                  <input type="text" value={city} onChange={e => setCity(e.target.value)} placeholder="e.g. Hyderabad" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Tehsil / Mandal</label>
                  <input type="text" value={tehsil} onChange={e => setTehsil(e.target.value)} placeholder="e.g. Serilingampally" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>State / Union Territory *</label>
                  <select value={stateUT} onChange={e => setStateUT(e.target.value)} required style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="">-- Select State/UT * --</option>
                    {statesList.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>District</label>
                  <input type="text" value={district} onChange={e => setDistrict(e.target.value)} placeholder="e.g. Ranga Reddy" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Nearest Police Station</label>
                  <input type="text" value={policeStation} onChange={e => setPoliceStation(e.target.value)} placeholder="e.g. Cyber Crime PS" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>6-Digit Pincode</label>
                  <input type="text" value={pincode} onChange={e => setPincode(e.target.value)} placeholder="e.g. 500081" style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }} />
                </div>
              </div>
            </div>

            {/* Card 4: Victim Relation & National ID Upload */}
            <div style={{ background: '#1e293b', padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h3 style={{ fontSize: '15px', color: '#60a5fa', margin: '0 0 16px 0', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                🪪 4. Victim Relation & Government Verification ID
              </h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Victim Relation</label>
                  <select value={victimRelation} onChange={e => setVictimRelation(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="Self">Self</option>
                    <option value="Parent">Parent</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Child">Child</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>National ID Document Type</label>
                  <select value={nationalIdType} onChange={e => setNationalIdType(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '13px' }}>
                    <option value="Aadhaar Card">Aadhaar Card</option>
                    <option value="PAN Card">PAN Card</option>
                    <option value="Voter ID">Voter ID</option>
                    <option value="Passport">Passport</option>
                    <option value="Driving License">Driving License</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>Upload National ID Document (PDF / JPEG / PNG &lt; 5MB)</label>
                <input type="file" accept=".pdf,image/jpeg,image/png" onChange={handleFileUpload} style={{ padding: '10px', borderRadius: '8px', background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', width: '100%', fontSize: '13px' }} />
                {nationalIdDoc && (
                  <p style={{ color: '#10b981', fontSize: '12px', marginTop: '6px', fontWeight: 600 }}>✓ Attached: {nationalIdDoc.fileName} ({Math.round(nationalIdDoc.sizeBytes / 1024)} KB)</p>
                )}
              </div>
            </div>

            {/* Card 5: Gmail Sending Authorization */}
            <div style={{ padding: '20px', background: 'rgba(59, 130, 246, 0.1)', borderRadius: '16px', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 700, color: '#f8fafc' }}>
                <input type="checkbox" checked={isGmailAuthorized} onChange={e => setIsGmailAuthorized(e.target.checked)} style={{ width: '20px', height: '20px', accentColor: '#3b82f6' }} />
                Authorize CyberGuard to automatically dispatch evidence reports via verified Gmail
              </label>
              <p style={{ margin: '6px 0 0 32px', fontSize: '12px', color: '#94a3b8', lineHeight: '1.5' }}>
                When you initiate a report on official portals (NCRP, police unit), CyberGuard will automatically attach screenshot evidence and forensic data log packages.
              </p>
            </div>

            <button type="submit" style={{ width: '100%', padding: '16px', borderRadius: '12px', background: 'linear-gradient(135deg, #2563eb, #3b82f6)', color: '#fff', fontSize: '16px', fontWeight: 800, border: 'none', cursor: 'pointer', boxShadow: '0 8px 24px rgba(37,99,235,0.4)', marginTop: '8px' }}>
              Save Citizen Profile & Activate CyberGuard Protection 🛡️
            </button>
          </form>
        </div>
      )}

      {step === "SUCCESS" && (
        <div style={{ background: '#1e293b', padding: '48px 36px', borderRadius: '20px', textAlign: 'center', border: '1px solid rgba(16, 185, 129, 0.4)', maxWidth: '460px', width: '100%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.6)' }}>
          <div style={{ width: '64px', height: '64px', background: 'rgba(16, 185, 129, 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px', color: '#10b981', margin: '0 auto 20px auto', border: '1px solid #10b981' }}>
            ✓
          </div>
          <h2 style={{ margin: '0 0 10px 0', fontSize: '24px', fontWeight: 800, color: '#10b981' }}>CyberGuard Protection Activated!</h2>
          <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: '1.6', marginBottom: '20px' }}>
            Your Citizen Profile is verified. CyberGuard live web threat detection & pre-click redirect protection is now active in your browser.
          </p>
          <p style={{ color: '#64748b', fontSize: '12px' }}>Closing this tab automatically in 2 seconds...</p>
        </div>
      )}

    </div>
  );
}

export default function ExtensionLogin() {
  return (
    <Suspense fallback={<div style={{ color: '#fff', textAlign: 'center', marginTop: '20vh', fontFamily: 'system-ui' }}>Loading CyberShield Portal...</div>}>
      <ExtensionLoginContent />
    </Suspense>
  );
}
