import re

with open('apps/web/app/api/incidents/route.ts', 'r', encoding='utf-8') as f:
    ts = f.read()

# Add AI_EVIDENCE_RECEIVED log
log_injection = """
        console.log(`[AI_EVIDENCE_RECEIVED] hasScreenshot=${!!screenshotBase64} mimeType=image/jpeg imageBytes=${screenshotBase64.length} textLength=${incident.pageText ? incident.pageText.length : 0}`);
        let dispatchStatus = "N8N_NOT_CONFIGURED";
"""

ts = ts.replace('let dispatchStatus = "N8N_NOT_CONFIGURED";', log_injection)

with open('apps/web/app/api/incidents/route.ts', 'w', encoding='utf-8') as f:
    f.write(ts)
