# CyberGuard with Supabase (Windows)

1. Install Node.js 20+ and run `npm install`.
2. Create a Supabase project. Put its pooler connection string in `DATABASE_URL` and its direct connection string in `DIRECT_URL`.
3. Copy the Supabase Project URL, anon key, and service-role key into `.env`. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only.
4. Create a private Storage bucket named `cyberguard-evidence`.
5. Enable Google in Supabase Authentication and add `http://localhost:3000/dashboard` as a redirect URL.
6. Run `npm run db:generate`, `npm run db:push`, and `npm run db:seed`.
7. Docker is optional and only runs n8n: `docker compose up -d n8n`. PostgreSQL is not run locally.
8. Optionally install Ollama and run `ollama pull gemma3:4b`.
9. Run `npm run doctor` and `npm run dev`.
10. Run `npm run extension:build`; load `apps/extension/dist` with Chrome Developer mode.

Supabase credentials are required for live database, Auth, and Storage verification.
