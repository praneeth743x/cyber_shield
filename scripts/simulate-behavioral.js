async function runTests() {
  console.log("--- TEST 4: BEHAVIORAL REDIRECT ---");
  const res1 = await fetch("http://localhost:3000/api/incidents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: "https://bad-destination.com/win-prize-fresh",
      pageTitle: "Claim your Prize",
      pageText: "Congratulations, you won a free iPhone. Enter your credit card to pay for shipping.",
      redirectCount: 3,
      behavioralContext: {
        triggerEvent: "CLICK",
        clickData: {
          targetUrl: "http://ad-tracker.com/clk?id=123",
          tag: "BUTTON",
          visibleText: "Click Here to Read More"
        },
        redirectChain: [
          "http://ad-tracker.com/clk?id=123",
          "http://some-affiliate-network.com/redir?offer=iphone",
          "https://bad-destination.com/win-prize"
        ],
        sourceTabUrl: "https://news-site.example"
      }
    })
  });
  const data1 = await res1.json();
  console.log("Backend response for Behavioral Incident:", data1);

  if (data1.accepted) {
    console.log(`\nWaiting for N8N / AI processing on Incident ${data1.incidentId}...`);
    for (let i = 0; i < 15; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const res2 = await fetch("http://localhost:3000/api/incidents");
      const incidents = await res2.json();
      const incident = incidents.find(inc => inc.id === data1.incidentId);
      if (incident && incident.aiAnalysisStatus === "COMPLETED") {
        console.log(`\n=== FINAL RESULTS ===`);
        console.log(`Category: ${incident.category} (${incident.severity})`);
        console.log(`Confidence: ${incident.confidence}`);
        console.log(`Deterministic Reason: ${incident.detectionReason}`);
        console.log(`AI Reason: ${incident.aiReason}`);
        console.log(`Signals:`, incident.signals.map(s => s.name).join(", "));
        return;
      }
    }
    console.log("Timed out waiting for N8N.");
  }
}

runTests();
