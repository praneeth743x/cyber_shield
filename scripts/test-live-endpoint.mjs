async function test() {
  const url = "https://cyber-shield-web-seven.vercel.app/api/incidents";
  const dummySession = {
    sessionId: "test-sess-" + Date.now(),
    tabId: 1,
    currentUrl: "https://www.google.com",
    threatSignals: [],
    documents: [],
    riskState: "SCANNING",
    createdAt: Date.now()
  };

  for (const [label, userToken] of [
    ["string token", "token_123"],
    ["null token", null],
    ["email string token", "citizen@cybershield.gov.in"],
    ["object token", { email: "citizen@cybershield.gov.in" }]
  ]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: dummySession, userToken })
      });
      const data = await res.json().catch(() => null);
      console.log(`${label}: HTTP ${res.status}`, data ? JSON.stringify(data).slice(0, 120) : "");
    } catch (e) {
      console.log(`${label}: Fetch error: ${e.message}`);
    }
  }
}
test();
