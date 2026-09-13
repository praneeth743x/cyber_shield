# CyberGuard

CyberGuard is a browser-assisted cybersecurity incident platform. A Chrome Manifest V3 extension monitors the active page, applies deterministic detection rules, shows an in-page Safety Bar, and sends suspicious findings to the web/API. The backend stores incidents in Supabase PostgreSQL through Prisma, uploads valid screenshot evidence to private Supabase Storage, and prepares assisted reporting records for official channels. It does not declare a site illegal, bypass CAPTCHA/OTP, or automate external-government submissions.

## Antigravity handoff

This repository is an early working prototype being migrated to Antigravity for continued implementation. Preserve the existing modular layout and complete missing production work rather than replacing it with a new architecture.

```text
apps/web                 Next.js dashboard, admin view, API routes, Supabase helpers
apps/extension           Chrome MV3 service worker, content Safety Bar, popup
packages/database        Prisma schema, generated-client configuration, synthetic seed
packages/detection       Deterministic rule engine and tests
packages/shared          Shared Zod input schema and category/severity types
scripts/doctor.mjs       Environment diagnostics
```

### Existing flow

1. The extension sends URL, title, page text, and navigation count to `POST /api/incidents`.
2. The detection package classifies synthetic phishing, scam, malware, betting, adult-content, fraud, and redirect signals.
3. Prisma records incidents, signals, audit events, and assisted complaint records.
4. PNG/JPEG screenshot data URLs are server-validated, SHA-256 hashed, and written to private Supabase Storage.
5. Dashboard and admin pages query Prisma for database-backed counts.

### Work Antigravity should continue

- Complete Supabase Auth session/callback handling and enforce server-side user/admin authorization on every route.
- Implement extension screenshot capture using `chrome.tabs.captureVisibleTab`; Storage persistence is ready, but the extension does not yet send screenshots.
- Wire Ollama/Gemma strict-JSON analysis with deterministic fallback.
- Wire protected/idempotent n8n webhooks and execution logging.
- Add incident detail, signed evidence previews, reporting management, filtering, pagination, test coverage, rate limits, and production observability.
- Keep external reporting explicitly `ASSISTED` or `MANUAL` unless an authorized official API exists.

## Supabase and local start

Copy `.env.example` to `.env`; configure Supabase pooled `DATABASE_URL`, direct `DIRECT_URL`, project URL, anon key, server-only service-role key, and private `cyberguard-evidence` bucket. Enable Google in Supabase Authentication. Never expose the service-role key in the extension or a `NEXT_PUBLIC_` variable.

```powershell
npm install
npm run db:generate
npm run db:push
npm run db:seed
npm run doctor
npm run dev
```

Run `npm run extension:build`, then load `apps/extension/dist` through Chrome Developer Mode. `docker compose up -d n8n` starts only optional n8n; PostgreSQL is hosted by Supabase. See [SETUP.md](SETUP.md) for Windows details.

## Validation

`npm install`, `npm run db:generate`, `npm run typecheck`, and `npm run extension:build` pass without Supabase credentials. Live database, Storage, OAuth, and webhook verification requires a configured Supabase project.
