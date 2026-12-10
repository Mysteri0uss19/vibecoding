"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const displayNameSchema = z.string().trim().min(1, "กรุณากรอกชื่อที่ต้องการแสดง").max(80, "ชื่อต้องไม่เกิน 80 ตัวอักษร");

export async function updateDisplayNameAction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fsettings");
  const parsed = displayNameSchema.safeParse(formData.get("display_name"));
  if (!parsed.success) redirect("/settings?error=invalid");
  const { error } = await supabase.from("profiles").update({
    display_name: parsed.data,
  }).eq("id", user.id);
  if (error) redirect("/settings?error=save");
  revalidatePath("/");
  revalidatePath("/upload");
  revalidatePath("/admin");
  redirect("/settings?saved=1");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
