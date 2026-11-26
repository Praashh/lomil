import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let clientInstance: SupabaseClient | undefined;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

// Returns the lazily initialized singleton Supabase client for storage operations. 
export function getStorageClient(): SupabaseClient {
  if (!clientInstance) {
    const supabaseUrl = requireEnv("SUPABASE_URL");
    const supabaseKey =
      process.env["SUPABASE_SECRET_KEY"] ||
      process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
      requireEnv("SUPABASE_PUBLISHABLE_KEY");

    clientInstance = createClient(supabaseUrl, supabaseKey);
  }

  return clientInstance;
}

export function getStorageBucket(): string {
  return requireEnv("SUPABASE_STORAGE_BUCKET");
}

export type { SupabaseClient };
