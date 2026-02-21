import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "../config/env";

export let supabase: SupabaseClient | null = null;

if (isSupabaseConfigured()) {
  supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

export const STORAGE_BUCKET = env.SUPABASE_STORAGE_BUCKET;
