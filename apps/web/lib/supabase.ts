import { createClient } from "@supabase/supabase-js";

export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || "https://pxjoqgocrzkjkzbvclfk.supabase.co";
}

export function getSupabaseAnonKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "placeholder-anon-key"
  );
}

export function getSupabaseSecretKey(): string {
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (secret && secret !== "your-supabase-service-role-key" && secret !== "placeholder-secret-key") {
    return secret;
  }
  return getSupabaseAnonKey();
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  return !!url && !!key && url.startsWith("http") && key !== "placeholder-secret-key";
}

export function supabaseAdmin() {
  return createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

let browserClient: any = null;

export function supabaseBrowser() {
  if (typeof window === "undefined") {
    return createClient(getSupabaseUrl(), getSupabaseAnonKey());
  }
  
  if (!browserClient) {
    browserClient = createClient(getSupabaseUrl(), getSupabaseAnonKey());
  }
  return browserClient;
}
