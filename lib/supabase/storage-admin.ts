import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createStorageAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function createJobImageUrl(path: string | null | undefined, expiresIn = 600) {
  if (!path) return null;
  const client = createStorageAdminClient();
  if (!client) return null;
  const { data, error } = await client.storage.from("job-images").createSignedUrl(path, expiresIn);
  return error ? null : data.signedUrl;
}
