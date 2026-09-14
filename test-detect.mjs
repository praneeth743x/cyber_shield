const { detect } = require('./packages/detection/dist/index.js'); // wait, the package is ESM, let's use dynamic import
(async () => {
  const { detect } = await import('./packages/detection/dist/index.js');
  const res = detect({
    url: "http://localhost:3000/demo",
    pageTitle: "CyberGuard Threat Detection Demo Hub",
    pageText: "Safe Demo Hub..." // I'll just fetch the actual localhost:3000/demo page text
  });
  console.log(res);
})();
