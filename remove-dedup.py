import re

with open('apps/web/app/api/incidents/route.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# The deduplication block looks like:
# const existing = await prisma.incident.findFirst({ ... });
# if (existing) { ... }

dedup_regex = r"const existing = await prisma\.incident\.findFirst\(\{[\s\S]*?if \(existing\) \{[\s\S]*?\}\n\s*"
content = re.sub(dedup_regex, "", content)

with open('apps/web/app/api/incidents/route.ts', 'w', encoding='utf-8') as f:
    f.write(content)
