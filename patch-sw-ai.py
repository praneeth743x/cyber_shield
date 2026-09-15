import re

# Patch service-worker.ts to pass ai data to content.ts
with open('apps/extension/src/service-worker.ts', 'r', encoding='utf-8') as f:
    sw = f.read()

# Inside pollForAIResult:
poll_replace = """          let finalRisk = session.riskState;
          if (data.severity === "CRITICAL" || data.severity === "HIGH") {
             finalRisk = "WARNING";
          } else if (data.severity === "LOW" || data.severity === "MEDIUM") {
             if (session.riskState === "SCANNING" || session.riskState === "UNKNOWN") {
                 finalRisk = "SAFE";
             }
          }
          session.riskState = finalRisk;
          
          chrome.tabs.sendMessage(tabId, {
            type: "STATE_UPDATE",
            riskState: finalRisk,
            result: data.result,
            referenceId: incidentId,
            aiConfidence: data.confidence,
            aiReason: data.category
          });"""

sw = re.sub(r'          let finalRisk = session\.riskState;[\s\S]*?referenceId: incidentId\s*\}\);', poll_replace, sw)

with open('apps/extension/src/service-worker.ts', 'w', encoding='utf-8') as f:
    f.write(sw)
