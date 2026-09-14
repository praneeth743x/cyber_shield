// Native fetch is available

async function runTests() {
  console.log("--- TEST 1: REAL WEBSITE (Simulation) ---");
  const res1 = await fetch("http://localhost:3000/api/incidents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: "https://rajabets7.com/signup-en/",
      pageTitle: "Rajabets Casino",
      pageText: "Welcome to Rajabets online casino. Sign up and claim your bonus deposit now!",
      screenshot: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      redirectCount: 0
    })
  });
  const data1 = await res1.json();
  console.log("Backend response for Rajabets:", data1);

  console.log("\nWaiting 15 seconds for AI analysis to finish...");
  await new Promise(r => setTimeout(r, 15000));

  const res2 = await fetch("http://localhost:3000/api/incidents");
  const incidents = await res2.json();
  const rajabetsIncident = incidents.find(i => i.url.includes("rajabets"));
  if (rajabetsIncident) {
    console.log(`Incident ID: ${rajabetsIncident.id}`);
    console.log(`Final Decision: ${rajabetsIncident.category} (${rajabetsIncident.severity}) - Confidence: ${rajabetsIncident.confidence}`);
    console.log(`Rule Detection Reasons: ${rajabetsIncident.detectionReason}`);
    console.log(`AI Vision Status: ${rajabetsIncident.aiAnalysisStatus}`);
  } else {
    console.log("Failed to find Rajabets incident in database!");
  }
}

runTests();
