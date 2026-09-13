import { createClient } from '@supabase/supabase-js';
function required(name: string): string { const value = process.env[name]; if (!value) throw new Error(`${name} is required. Configure Supabase in .env.`); return value; }
export function supabaseAdmin() { return createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), { auth: { autoRefreshToken: false, persistSession: false } }); }
export function supabaseBrowser() { return createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('NEXT_PUBLIC_SUPABASE_ANON_KEY')); }
