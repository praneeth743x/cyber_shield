import re

# Update service-worker.ts
with open('apps/extension/src/service-worker.ts', 'r', encoding='utf-8') as f:
    sw = f.read()
sw = sw.replace('https://cyber-shield-web-seven.vercel.app/api/incidents', 'http://localhost:3000/api/incidents')
with open('apps/extension/src/service-worker.ts', 'w', encoding='utf-8') as f:
    f.write(sw)

# Update popup.ts
with open('apps/extension/src/popup.ts', 'r', encoding='utf-8') as f:
    popup = f.read()
popup = popup.replace('https://cyber-shield-web-seven.vercel.app', 'http://localhost:3000')
with open('apps/extension/src/popup.ts', 'w', encoding='utf-8') as f:
    f.write(popup)
