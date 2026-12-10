import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createStorageAdminClient } from "@/lib/supabase/storage-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return new NextResponse("ไม่พบภาพประกาศ", { status: 404 });

  const supabase = await createClient();
  const { data: job, error: jobError } = await supabase.from("job_postings")
    .select("image_path,uploaded_by")
    .eq("id", id)
    .maybeSingle();
  // RLS returns only approved posts, the current user's posts, or posts that
  // their reviewer/admin role is allowed to inspect.
  if (jobError || !job?.image_path) return new NextResponse("ไม่พบภาพประกาศ", { status: 404 });
  if (job.image_path.split("/")[0] !== job.uploaded_by) return new NextResponse("ไม่พบภาพประกาศ", { status: 404 });

  const storage = createStorageAdminClient();
  if (!storage) {
    console.error("[job-image] Missing server storage credentials");
    return new NextResponse("ระบบแสดงภาพยังตั้งค่าไม่ครบ", { status: 503 });
  }
  const { data: image, error } = await storage.storage.from("job-images").download(job.image_path);
  if (error || !image) {
    console.error("[job-image] Storage download failed", { jobId: id, message: error?.message });
    return new NextResponse("โหลดภาพประกาศไม่สำเร็จ", { status: 404 });
  }
  const contentType = image.type.toLowerCase().split(";")[0].trim();
  if (!allowedMimeTypes.has(contentType)) return new NextResponse("ชนิดภาพไม่รองรับ", { status: 415 });

  return new NextResponse(image, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(image.size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      // Keep the URL stable; the browser can refresh it after its local cache expires.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
