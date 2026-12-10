import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";

const nullableText = { type: Type.STRING, nullable: true } as const;
const nullableInteger = { type: Type.INTEGER, nullable: true } as const;

export const jobExtractionSchema = z.object({
  position: z.string().nullable(),
  employer: z.string().nullable(),
  publisher: z.string().nullable(),
  description: z.string().nullable(),
  locations: z.array(z.string()),
  salary_type: z.enum(["range", "negotiable", "unspecified"]),
  salary_min: z.number().int().nonnegative().nullable(),
  salary_max: z.number().int().nonnegative().nullable(),
  salary_unit: z.enum(["monthly", "daily", "hourly", "other"]).nullable(),
  education: z.string().nullable(),
  min_age: z.number().int().nonnegative().nullable(),
  max_age: z.number().int().nonnegative().nullable(),
  work_type: z.string().nullable(),
  contact: z.object({ phone: z.string().nullable(), line_id: z.string().nullable() }),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  needs_review: z.array(z.string()),
}).superRefine((job, context) => {
  if (job.salary_type === "range") {
    if (job.salary_min === null || job.salary_max === null || job.salary_min > job.salary_max) {
      context.addIssue({ code: "custom", message: "ช่วงเงินเดือนต้องมีค่าต่ำสุดและสูงสุดที่ถูกต้อง", path: ["salary_min"] });
    }
    if (job.salary_unit === null) {
      context.addIssue({ code: "custom", message: "ช่วงเงินเดือนต้องระบุหน่วยค่าจ้าง", path: ["salary_unit"] });
    }
  } else if (job.salary_min !== null || job.salary_max !== null || job.salary_unit !== null) {
    context.addIssue({ code: "custom", message: "เงินเดือนที่ไม่ใช่ช่วงต้องไม่มีค่าต่ำสุดหรือสูงสุด", path: ["salary_min"] });
  }
  if (job.min_age !== null && job.max_age !== null && job.min_age > job.max_age) {
    context.addIssue({ code: "custom", message: "อายุขั้นต่ำต้องไม่เกินอายุสูงสุด", path: ["min_age"] });
  }
});

export type ExtractedJob = z.infer<typeof jobExtractionSchema>;

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    position: nullableText,
    employer: nullableText,
    publisher: nullableText,
    description: nullableText,
    locations: { type: Type.ARRAY, items: { type: Type.STRING } },
    salary_type: { type: Type.STRING, enum: ["range", "negotiable", "unspecified"] },
    salary_min: { type: Type.INTEGER, nullable: true },
    salary_max: { type: Type.INTEGER, nullable: true },
    salary_unit: nullableText,
    education: nullableText,
    min_age: nullableInteger,
    max_age: nullableInteger,
    work_type: nullableText,
    contact: {
      type: Type.OBJECT,
      properties: { phone: nullableText, line_id: nullableText },
      required: ["phone", "line_id"],
    },
    deadline: nullableText,
    needs_review: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "position", "employer", "publisher", "description", "locations", "salary_type",
    "salary_min", "salary_max", "salary_unit", "education", "min_age", "max_age",
    "work_type", "contact", "deadline", "needs_review",
  ],
};

const extractionPrompt = `อ่านภาพประกาศงานและดึงข้อมูลเป็น JSON ตามสคีมาที่กำหนด โดยยึดข้อความที่เห็นในภาพเท่านั้น
ข้อกำหนดการดึงข้อมูลจากภาพ:
- ห้ามเดาหรือเติมข้อมูลจากความรู้ภายนอก; ถ้าไม่เห็นหรืออ่านไม่ชัดให้ใส่ null และเพิ่มชื่อช่องใน needs_review
- แยกนายจ้างที่รับสมัครออกจากผู้เผยแพร่ประกาศ โดยห้ามนำชื่อเพจ/กลุ่ม/หน่วยงานผู้เผยแพร่ไปใส่ใน employer
- เงินเดือนหมายถึงค่าจ้างเท่านั้น ไม่รวมค่าเดินทางหรือสวัสดิการ; ใช้ range เมื่อเห็นตัวเลขค่าจ้างต่ำสุดและสูงสุดชัดเจน, ใช้ negotiable เมื่อระบุว่า "ตามตกลง", และถ้าไม่มีตัวเลข/ข้อความตามตกลงให้ใช้ unspecified
- salary_min และ salary_max เป็นตัวเลข ไม่ใส่สัญลักษณ์สกุลเงิน; salary_unit ใช้ monthly, daily, hourly หรือ other ตามที่เห็นชัด มิฉะนั้นเป็น null และเพิ่ม salary_unit ใน needs_review
- ถ้าไม่ใช่ range ให้ salary_min, salary_max และ salary_unit เป็น null; ห้ามรวมค่าจ้างกับสวัสดิการหรือคำนวณตัวเลขขึ้นเอง
- เก็บเฉพาะเบอร์โทร/Line สำหรับสมัครงาน; ห้ามนำเบอร์แจ้งเบาะแส ร้องเรียน หรือเบอร์ที่ไม่ได้ระบุเพื่อสมัครงานลง contact; ถ้าไม่แน่ใจให้เป็น null และเพิ่ม contact.phone ใน needs_review
- แปลงปี พ.ศ. เป็น ค.ศ. โดยลบ 543; ปี พ.ศ. แบบย่อสองหลักให้เติม 25 ด้านหน้าแล้วลบ 543; ถ้าไม่แน่ใจให้ deadline เป็น null และเพิ่ม deadline ใน needs_review
- deadline ใช้รูปแบบ YYYY-MM-DD
- ถ้าไม่พบสถานที่ให้ locations เป็น [] และเพิ่ม locations ใน needs_review; เก็บทุกจังหวัด/สาขาที่ระบุโดยไม่รวมจังหวัดเอง
- needs_review คือรายชื่อช่องที่อ่านไม่พบ อ่านไม่ชัด หรือควรให้คนตรวจ; ถ้าภาพไม่ใช่ประกาศงานให้ข้อความทุกช่องเป็น null, locations เป็น [], contact มีค่า null ทั้งคู่, salary_type เป็น unspecified และใส่ position ใน needs_review`;

export class JobExtractionError extends Error {
  constructor(message: string, readonly code: "configuration" | "empty_response" | "invalid_response" | "provider_error", options?: { cause?: unknown }) {
    super(message, options);
    this.name = "JobExtractionError";
  }
}

type GeminiClient = Pick<GoogleGenAI, "models">;

export function createJobExtractor(client: GeminiClient, model: string) {
  return async function extract(imageBytes: Uint8Array, mimeType: string): Promise<ExtractedJob> {
    let response;
    try {
      response = await client.models.generateContent({
        model,
        contents: [{
          role: "user",
          parts: [
            { text: extractionPrompt },
            { inlineData: { mimeType, data: Buffer.from(imageBytes).toString("base64") } },
          ],
        }],
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0,
        },
      });
    } catch (cause) {
      throw new JobExtractionError("เรียกบริการอ่านภาพไม่สำเร็จ กรุณาลองใหม่ภายหลัง", "provider_error", { cause });
    }

    if (!response.text) {
      throw new JobExtractionError("โมเดลไม่ส่งข้อมูลกลับมา", "empty_response");
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(response.text);
    } catch {
      throw new JobExtractionError("ผลจากโมเดลไม่ใช่ JSON ที่ถูกต้อง", "invalid_response");
    }

    const parsed = jobExtractionSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new JobExtractionError("ผลจากโมเดลไม่ตรงตามรูปแบบข้อมูลประกาศงาน", "invalid_response");
    }
    return parsed.data;
  };
}

export async function extractJobFromImage(imageBytes: Uint8Array, mimeType: string): Promise<ExtractedJob> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
    throw new JobExtractionError("ยังไม่ได้ตั้งค่า GEMINI_API_KEY หรือ GEMINI_MODEL", "configuration");
  }
  const client = new GoogleGenAI({ apiKey });
  return createJobExtractor(client, model)(imageBytes, mimeType);
}
