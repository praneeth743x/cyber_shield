(async () => {
  const text = await (await fetch('http://localhost:3000/demo')).text();
  console.log("TEXT length:", text.length);
  // Send it to the API
  const res = await fetch('http://localhost:3000/api/incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: "http://localhost:3000/demo",
      pageTitle: "CyberGuard Threat Detection Demo Hub",
      pageText: text.substring(0, 5000), // simulate content.ts
      redirectCount: 0 // simulate fresh tab
    })
  });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2));
})();
