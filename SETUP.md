# CyberGuard Setup & Deployment Guide (Windows)

This document explains step-by-step how to set up, configure, build, run, and verify the CyberGuard platform.

---

## 1. Prerequisites

- **Node.js**: v20 or higher (`node -v`)
- **npm**: v10 or higher (`npm -v`)
- **Git**: installed (`git --version`)
- **Google Chrome Browser**: Manifest V3 extension loading
- **Supabase Account**: (Free tier at [supabase.com](https://supabase.com))
- **Ollama**: (Optional for local AI evaluation, [ollama.com](https://ollama.com))

---

## 2. Environment Configuration

1. Clone or navigate to the project directory:
   ```cmd
   cd C:\Users\prane\.gemini\antigravity\scratch\cyber-shield
   ```
2. Copy `.env.example` to `.env`:
   ```cmd
   copy .env.example .env
   ```
3. Open `.env` and fill in your Supabase connection strings:
   - `DATABASE_URL`: Supabase Transaction Pooler URL (`postgresql://postgres.PROJECT_REF:...`)
   - `DIRECT_URL`: Supabase Direct PostgreSQL Connection URL
   - `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase Project URL (`https://PROJECT_REF.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase anon key
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase service role secret key
   - `SUPABASE_EVIDENCE_BUCKET`: `cyberguard-evidence`

---

## 3. Database Initialization & Seed Data

1. Install monorepo dependencies:
   ```cmd
   npm install
   ```
2. Generate Prisma Client:
   ```cmd
   npm run db:generate
   ```
3. Push database schema to Supabase PostgreSQL:
   ```cmd
   npm run db:push
   ```
4. Seed realistic synthetic demo data (20 users, 6 portals, 100 incidents, 50 complaints):
   ```cmd
   npm run db:seed
   ```

---

## 4. Google OAuth Setup (Optional for SSO Login)

1. Open Google Cloud Console -> **APIs & Services** -> **Credentials**.
2. Create an **OAuth 2.0 Client ID** (Web application).
3. Set Authorized Redirect URI:
   `http://localhost:3000/api/auth/callback/google`
4. Copy `Client ID` and `Client Secret` into `.env`:
   ```env
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your-client-secret"
   ```

---

## 5. Local AI (Ollama + Gemma 3 4B) Setup

1. Install Ollama from [ollama.com](https://ollama.com).
2. Pull the Gemma 3 4B model:
   ```cmd
   ollama pull gemma3:4b
   ```
3. Verify model status:
   ```cmd
   ollama list
   ```

---

## 6. Build Chrome Extension

1. Build extension bundle:
   ```cmd
   npm run extension:build
   ```
2. Open Chrome browser and go to `chrome://extensions`.
3. Enable **Developer mode** toggle in top-right.
4. Click **Load unpacked** and select directory:
   `C:\Users\prane\.gemini\antigravity\scratch\cyber-shield\apps\extension\dist`

---

## 7. Run Web Application & Diagnostics

1. Run diagnostic doctor command:
   ```cmd
   npm run doctor
   ```
2. Start Next.js development server:
   ```cmd
   npm run dev
   ```
3. Open browser at:
   - Admin Intelligence Portal: `http://localhost:3000/admin`
   - User Dashboard: `http://localhost:3000/dashboard`
   - Safe Demo Hub: `http://localhost:3000/demo`

---

## 8. Safe Demo Verification Procedure

1. Open `http://localhost:3000/demo` in Chrome with extension loaded.
2. Click on **Demo Phishing Scenario**.
3. Observe floating CyberGuard Safety Bar:
   - `SCANNING` -> `WARNING` -> screenshot capture -> `REPORTED`
4. Check Admin Portal at `http://localhost:3000/admin`:
   - Verify incident recorded under PHISHING category.
   - Verify complaint routed to National Cyber Crime Reporting Portal / I4C.
