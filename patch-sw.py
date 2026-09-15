import re

with open('apps/extension/src/service-worker.ts', 'r', encoding='utf-8') as f:
    ts = f.read()

# Add SCREENSHOT_CAPTURED log
log_injection = """
        console.log(`[SCREENSHOT_CAPTURED] mimeType=image/jpeg byteLength=${screenshotDataUrl.length}`);
        logTrace(session, "SCREENSHOT_DONE", { bytes: screenshotDataUrl.length });
"""

ts = ts.replace('logTrace(session, "SCREENSHOT_DONE", { bytes: screenshotDataUrl ? screenshotDataUrl.length : 0 });', log_injection)

with open('apps/extension/src/service-worker.ts', 'w', encoding='utf-8') as f:
    f.write(ts)
