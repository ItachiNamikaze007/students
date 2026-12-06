import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./config";

/**
 * Server-only Supabase Admin Client using SUPABASE_SERVICE_ROLE_KEY.
 * Allows Principal / Teacher to provision auth users & students
 * without replacing their own active browser session.
 */
export function createAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !isSupabaseConfigured() ||
    !url ||
    !serviceKey ||
    serviceKey.includes("your-service-role-key")
  ) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
