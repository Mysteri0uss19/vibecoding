"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireReviewer } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export type AdminActionState = { error?: string; success?: string };

export async function signOutAdminAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function setReviewerAccessAction(formData: FormData) {
  const { supabase } = await requireAdmin("/admin/team");
  const parsed = z.object({
    user_id: z.string().uuid(),
    can_review_jobs: z.enum(["true", "false"]),
  }).safeParse({
    user_id: formData.get("user_id"),
    can_review_jobs: formData.get("can_review_jobs"),
  });
  if (!parsed.success) redirect("/admin/team?error=invalid");

  const enabled = parsed.data.can_review_jobs === "true";
  const { data, error } = await supabase.rpc("set_reviewer_access", {
    target_user_id: parsed.data.user_id,
    enabled,
  });
  if (error || data !== true) redirect("/admin/team?error=save");
  revalidatePath("/admin/team");
  revalidatePath("/admin");
  redirect("/admin/team?updated=1");
}

const nullableString = (max: number) => z.string().trim().max(max).nullable();
const webUrl = z.string().url().max(2048).refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
}, "ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://");
const jobPayloadSchema = z.object({
  id: z.string().uuid(),
  image_path: z.string().min(1).max(1024),
  source_type: z.enum(["government", "facebook_page", "line_group", "company_website", "notice", "other"]),
  source_detail: nullableString(300),
  source_url: z.union([z.literal(""), webUrl]).transform((v) => v || null),
  position: z.string().trim().min(1).max(200),
  employer: nullableString(300),
  description: nullableString(15000),
  locations: z.array(z.string().trim().min(1).max(100)).max(100),
  salary_type: z.enum(["range", "negotiable", "unspecified"]),
  salary_min: z.number().int().nonnegative().max(10_000_000).nullable(),
  salary_max: z.number().int().nonnegative().max(10_000_000).nullable(),
  salary_unit: z.enum(["monthly", "daily", "hourly", "other"]).nullable(),
  education: nullableString(300),
  min_age: z.number().int().min(0).max(100).nullable(),
  max_age: z.number().int().min(0).max(100).nullable(),
  work_type: nullableString(300),
  contact: z.object({ phone: nullableString(50), line_id: nullableString(100) }),
  deadline: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null),
  needs_review: z.array(z.string().max(100)).max(50),
}).strict().superRefine((job, ctx) => {
  if (job.salary_type === "range") {
    if (job.salary_min === null || job.salary_max === null || job.salary_min > job.salary_max || !job.salary_unit) {
      ctx.addIssue({ code: "custom", message: "กรุณาตรวจช่วงเงินเดือนและหน่วยค่าจ้าง", path: ["salary_min"] });
    }
  } else if (job.salary_min !== null || job.salary_max !== null || job.salary_unit !== null) {
    ctx.addIssue({ code: "custom", message: "เงินเดือนแบบตามตกลง/ไม่ระบุต้องไม่มีตัวเลขช่วงเงินเดือน", path: ["salary_min"] });
  }
  if (job.min_age !== null && job.max_age !== null && job.min_age > job.max_age) {
    ctx.addIssue({ code: "custom", message: "อายุขั้นต่ำต้องไม่เกินอายุสูงสุด", path: ["min_age"] });
  }
});

function revalidateJob(id: string) {
  revalidatePath("/admin");
  revalidatePath(`/admin/${id}`);
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/");
}

export async function updateJobAction(_previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const { supabase } = await requireReviewer();
  const raw = formData.get("payload");
  if (typeof raw !== "string" || raw.length > 25_000) return { error: "ข้อมูลฟอร์มไม่ถูกต้องหรือมีขนาดใหญ่เกินไป" };
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { error: "ข้อมูลฟอร์มไม่ใช่ JSON ที่ถูกต้อง" }; }
  const parsed = jobPayloadSchema.safeParse(json);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "กรุณาตรวจสอบข้อมูลในฟอร์ม" };
  const job = parsed.data;
  const { error } = await supabase.from("job_postings").update({
    source_type: job.source_type, source_detail: job.source_detail, source_url: job.source_url,
    position: job.position, employer: job.employer, description: job.description,
    locations: job.locations, salary_type: job.salary_type, salary_min: job.salary_min,
    salary_max: job.salary_max, salary_unit: job.salary_unit, education: job.education,
    min_age: job.min_age, max_age: job.max_age, work_type: job.work_type,
    contact: job.contact, deadline: job.deadline, needs_review: job.needs_review,
    updated_at: new Date().toISOString(),
  }).eq("id", job.id);
  if (error) return { error: "บันทึกการแก้ไขไม่สำเร็จ ตรวจสอบสิทธิ์หรือข้อมูลแล้วลองใหม่" };
  revalidateJob(job.id);
  return { success: "บันทึกการแก้ไขแล้ว" };
}

const decisionSchema = z.object({ id: z.string().uuid() });
async function updateStatus(formData: FormData, status: "approved" | "rejected" | "hidden", reason?: string) {
  const { supabase } = await requireReviewer();
  const parsed = decisionSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "รหัสประกาศไม่ถูกต้อง" };
  if (status === "approved") {
    const { data, error } = await supabase.rpc("approve_job_posting", { target_job_id: parsed.data.id });
    if (error || data !== true) return { error: "อนุมัติไม่สำเร็จ รายการอาจไม่อยู่ในสถานะรอตรวจแล้ว" };
    revalidateJob(parsed.data.id);
    return { success: "อนุมัติประกาศแล้ว" };
  }
  const update = status === "rejected"
      ? { status, reject_reason: reason, updated_at: new Date().toISOString() }
      : { status, updated_at: new Date().toISOString() };
  const { error } = await supabase.from("job_postings").update(update).eq("id", parsed.data.id);
  if (error) return { error: "เปลี่ยนสถานะไม่สำเร็จ กรุณาลองใหม่" };
  revalidateJob(parsed.data.id);
  return { success: status === "rejected" ? "ปฏิเสธประกาศแล้ว" : "ซ่อนประกาศแล้ว" };
}

export async function approveJobAction(_previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  return updateStatus(formData, "approved");
}

export async function rejectJobAction(_previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const reason = formData.get("reason");
  const validReason = z.string().trim().min(3, "กรุณาใส่เหตุผลอย่างน้อย 3 ตัวอักษร").max(1000, "เหตุผลยาวเกินไป").safeParse(reason);
  if (!validReason.success) return { error: validReason.error.issues[0]?.message ?? "กรุณาระบุเหตุผล" };
  return updateStatus(formData, "rejected", validReason.data);
}

export async function hideJobAction(_previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  return updateStatus(formData, "hidden");
}
