# CyberGuard

**Real-Time Web Threat Detection, Evidence Capture & Automated Cybercrime Reporting Platform**

CyberGuard is an end-to-end cybersecurity platform consisting of a Chrome Manifest V3 Extension, Next.js Web Dashboard & Admin Cyber-Incident Intelligence Portal, Supabase PostgreSQL Database, Evidence Storage with SHA-256 Hashing, Local Ollama AI (Gemma 3 4B) Threat Analysis, and n8n Workflow Automation.

---

## 🏗️ Repository Architecture

```text
apps/
  web/                  Next.js App Router (Admin Portal, User Dashboard, Safe Demo, API)
  extension/            Chrome Manifest V3 Extension (4-State Safety Bar, Popup UI, Background Worker)
packages/
  database/             Prisma schema & synthetic seed data generator
  detection/            Layered deterministic detection engine & threat rules
  ai/                   Ollama + Gemma 3 4B threat analysis engine with Zod schema validation
  reporting/            Government & regulatory reporting channels directory & category router
  shared/               Centralized TypeScript types & Zod validation schemas
n8n/
  workflows/            CyberGuard workflow automation JSON definition
scripts/
  doctor.mjs            Automated diagnostic CLI tool
```

---

## ⚡ Key Features

1. **4-State In-Page Safety Bar**:
   Injected floating bar displaying `SAFE`, `SCANNING`, `WARNING`, and `REPORTED` states with smooth animations and zero browser popups.
2. **Redesigned Chrome Extension Popup**:
   Dark cybersecurity SaaS UI showing active protection toggle, statistics, user account state, and direct intelligence portal navigation.
3. **Layered Detection & Local AI**:
   Combines rule-based pattern matching with local Ollama Gemma 3 4B structured JSON evaluation and fallback handling.
4. **Evidence Capture & Cryptographic Hashing**:
   Captures visible active tab screenshots on qualifying threats, computes SHA-256 hashes, and uploads to Supabase Storage.
5. **Admin Cyber-Incident Intelligence Portal**:
   Comprehensive intelligence view with category analytics, official reporting portal stats, domain intelligence ranking, evidence records, and audit log stream.
6. **Government Reporting Channel Directory**:
   Routes incidents to I4C (`cybercrime.gov.in`), Sanchar Saathi (`sancharsaathi.gov.in`), RBI Sachet (`sachet.rbi.org.in`), SEBI SCORES, National Consumer Helpline, and TRAI.
7. **Safe Demonstration Environment**:
   Controlled interactive demo scenarios for Phishing, Online Scams, Malware Indicators, Illegal Gambling, Unauthorized Redirects, and Inappropriate Content.

---

## 🚀 Quick Start Commands

```cmd
# 1. Install workspace dependencies
npm install

# 2. Compile Prisma Client
npm run db:generate

# 3. Build Chrome Extension
npm run extension:build

# 4. Seed Database with Synthetic Demo Data
npm run db:seed

# 5. Run System Doctor Diagnostics
npm run doctor

# 6. Start Web Application
npm run dev
```

See [SETUP.md](SETUP.md) for full Windows configuration details.
