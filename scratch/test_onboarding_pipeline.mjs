const BASE_URL = "http://localhost:3000";

async function runVerification() {
  console.log("=== STEP 1: TEST GOOGLE AUTH API (/api/user/auth) ===");
  const authRes = await fetch(`${BASE_URL}/api/user/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "test.rajesh@cyberguard.gov.in",
      name: "Rajesh Kumar",
      googleId: "google_10982374981"
    })
  });
  const authData = await authRes.json();
  console.log("Auth Response:", authData);

  console.log("\n=== STEP 2: TEST PROFILE SAVE API (/api/user/profile) ===");
  const profileRes = await fetch(`${BASE_URL}/api/user/profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "test.rajesh@cyberguard.gov.in",
      fullName: "Rajesh Kumar",
      mobileNumber: "9876543210",
      stateUT: "Maharashtra"
    })
  });
  const profileData = await profileRes.json();
  console.log("Profile Response:", profileData);

  if (authData.success && authData.user?.id) {
    console.log("\n=== STEP 3: TEST INCIDENT INGESTION & REPORTABILITY API ===");
    const incRes = await fetch(`${BASE_URL}/api/incidents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userToken: authData.user.id,
        session: {
          sessionId: "inc_test_123",
          tabId: 101,
          currentDocumentId: "doc_101",
          currentUrl: "https://fake-bank-login-phishing.xyz/login",
          events: [],
          documents: [{ documentId: "doc_101", tabId: 101, frameId: 0, url: "https://fake-bank-login-phishing.xyz/login", loadedAt: Date.now(), pageText: "Bank Login Enter Password OTP Account Verification Phishing", pageTitle: "Bank Login" }],
          threatSignals: [{ signalId: "sig1", type: "CREDENTIAL_HARVESTING", source: "DETECTOR", timestamp: Date.now(), confidence: 0.95, evidence: "Login Form", sessionId: "inc_test_123", documentId: "doc_101", description: "Credential harvesting form detected" }],
          riskState: "HIGH_RISK",
          riskScore: 85,
          category: "PHISHING",
          categoryConfidence: 0.95,
          classification: "PHISHING",
          createdAt: Date.now(),
          lastUpdatedAt: Date.now()
        }
      })
    });
    const incData = await incRes.json();
    console.log("Incident Ingestion:", incData);

    if (incData.accepted && incData.incidentId) {
      console.log("\n=== STEP 4: EVALUATE REPORTABILITY ENGINE (/api/incidents/reportability) ===");
      const repRes = await fetch(`${BASE_URL}/api/incidents/reportability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ incidentId: incData.incidentId, userEmail: "test.rajesh@cyberguard.gov.in" })
      });
      const repData = await repRes.json();
      console.log("Reportability Result:", repData);

      console.log("\n=== STEP 5: SUBMIT OTP TO NCRP (/api/reporting/ncrp) ===");
      const otpRes = await fetch(`${BASE_URL}/api/reporting/ncrp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VERIFY_OTP",
          incidentId: incData.incidentId,
          otp: "889421",
          userEmail: "test.rajesh@cyberguard.gov.in"
        })
      });
      const otpData = await otpRes.json();
      console.log("NCRP Submission Result:", otpData);
    }
  }
}

setTimeout(runVerification, 1000);
