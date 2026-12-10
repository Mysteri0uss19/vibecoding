import { NextResponse } from "next/server";
import { z } from "zod";
import { extractJobFromImage, JobExtractionError } from "@/lib/extract";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const bucketName = "job-images";
const maxImageBytes = 10 * 1024 * 1024;
const maxJsonBytes = 8 * 1024;
const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const requestSchema = z.object({ path: z.string().trim().min(1).max(1024) }).strict();

async function readJsonWithinLimit(request: Request): Promise<{ value?: unknown; tooLarge: boolean }> {
  if (!request.body) return { value: null, tooLarge: false };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxJsonBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { value: JSON.parse(new TextDecoder().decode(body)), tooLarge: false };
}

function detectImageMimeType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

function errorResponse(message: string, status: number, code: string) {
  return NextResponse.json({ error: { message, code } }, { status });
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8 * 1024) {
    return errorResponse("ส่งเฉพาะ path ของภาพ ไม่ต้องแนบไฟล์", 413, "request_too_large");
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return errorResponse("กรุณาเข้าสู่ระบบก่อนอ่านภาพ", 401, "unauthorized");
  }

  let rawBody: unknown;
  try {
    const body = await readJsonWithinLimit(request);
    if (body.tooLarge) {
      return errorResponse("ส่งเฉพาะ path ของภาพ ไม่ต้องแนบไฟล์", 413, "request_too_large");
    }
    rawBody = body.value;
  } catch {
    return errorResponse("ข้อมูลคำขอไม่ใช่ JSON ที่ถูกต้อง", 400, "invalid_json");
  }
  const body = requestSchema.safeParse(rawBody);
  if (!body.success) {
    return errorResponse("กรุณาส่ง path ของภาพใน Storage", 400, "invalid_path");
  }

  const segments = body.data.path.split("/");
  if (
    segments.length < 2 ||
    segments[0] !== user.id ||
    segments.some((segment) => !segment || segment === "." || segment === "..")
  ) {
    return errorResponse("path ต้องอยู่ในโฟลเดอร์ของบัญชีที่เข้าสู่ระบบ", 403, "forbidden_path");
  }

  const { data: withinLimit, error: rateLimitError } = await supabase.rpc("consume_extract_rate_limit");
  if (rateLimitError) {
    return errorResponse("ระบบจำกัดอัตรายังไม่พร้อม กรุณาตรวจว่ารัน migration 002 แล้ว", 503, "rate_limit_unavailable");
  }
  if (withinLimit !== true) {
    return errorResponse("เรียกอ่านภาพถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", 429, "rate_limited");
  }

  const { data: image, error: downloadError } = await supabase.storage
    .from(bucketName)
    .download(body.data.path);
  if (downloadError || !image) {
    return errorResponse("ดาวน์โหลดภาพไม่สำเร็จ ตรวจสอบ path และสิทธิ์ของไฟล์", 404, "image_not_found");
  }

  if (image.size === 0) {
    return errorResponse("ไฟล์ภาพว่างเปล่า", 400, "empty_image");
  }
  if (image.size > maxImageBytes) {
    return errorResponse("ภาพต้องมีขนาดไม่เกิน 10 MB", 413, "image_too_large");
  }
  const mimeType = image.type.toLowerCase().split(";")[0].trim();
  if (!allowedMimeTypes.has(mimeType)) {
    return errorResponse("รองรับเฉพาะไฟล์ JPG, PNG และ WebP", 415, "unsupported_media_type");
  }

  try {
    const bytes = new Uint8Array(await image.arrayBuffer());
    if (detectImageMimeType(bytes) !== mimeType) {
      return errorResponse("ชนิดไฟล์จริงไม่ตรงกับชนิดที่ระบุ หรือไฟล์เสียหาย", 415, "invalid_image_content");
    }
    const result = await extractJobFromImage(bytes, mimeType);
    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof JobExtractionError) {
      if (error.code === "provider_error") {
        const cause = error.cause;
        const details = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause ?? "unknown provider error");
        const redacted = details.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]").replace(/(key|api[_-]?key)[=: ]+[^\s&,]+/gi, "$1=[REDACTED]").slice(0, 500);
        console.error("[api/extract] Gemini request failed", redacted);
      }
      const status = error.code === "configuration" ? 503 : error.code === "provider_error" ? 502 : 422;
      return errorResponse(error.message, status, error.code);
    }
    return errorResponse("เกิดข้อผิดพลาดระหว่างอ่านข้อมูลจากภาพ", 500, "unexpected_error");
  }
}
