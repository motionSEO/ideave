import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/shared/lib/serverEnv";

let admin: SupabaseClient | null = null;

/** 서버 라우트 전용(service-role). 계정 생성·아이디 저장처럼 사용자가 직접 하면 안 되는 쓰기에만 쓴다. */
export function getSupabaseAdmin(): SupabaseClient {
  if (admin) {
    return admin;
  }
  const url = getServerEnv("SUPABASE_URL");
  const serviceKey = getServerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.");
  }
  admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

/** 아이디가 이미 쓰이고 있는지 확인한다. */
export async function isHandleTaken(handle: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("profiles")
    .select("id")
    .eq("handle", handle)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return Boolean(data);
}
