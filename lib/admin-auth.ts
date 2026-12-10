import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireAdmin(returnTo = "/admin") {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError || profile?.role !== "admin") redirect("/admin/access-denied");
  return { supabase, user };
}

export async function requireReviewer(returnTo = "/admin") {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role,can_review_jobs").eq("id", user.id).maybeSingle();
  const isAdmin = profile?.role === "admin";
  const canReview = isAdmin || (profile?.role === "staff" && profile.can_review_jobs === true);
  if (profileError || !canReview) redirect("/admin/access-denied");
  return { supabase, user, isAdmin };
}
