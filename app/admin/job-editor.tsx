"use client";

import { useActionState, useState } from "react";
import type { ExtractedJob } from "@/lib/extract";
import EducationField from "@/app/education-field";
import { updateJobAction, type AdminActionState } from "./actions";

const sourceOptions = [["government", "หน่วยงานรัฐ"], ["facebook_page", "เฟซบุ๊กเพจ"], ["line_group", "กลุ่มไลน์"], ["company_website", "เว็บไซต์บริษัท"], ["notice", "ป้ายประกาศ"], ["other", "อื่นๆ"]] as const;
export type EditableJob = Omit<ExtractedJob, "publisher"> & { id: string; image_path: string; source_type: (typeof sourceOptions)[number][0]; source_detail: string | null; source_url: string | null };

export default function JobEditor({ initialJob, imageUrl }: { initialJob: EditableJob; imageUrl: string | null }) {
  const [job, setJob] = useState(initialJob);
  const [state, formAction, pending] = useActionState(updateJobAction, {} as AdminActionState);
  const [locationInput, setLocationInput] = useState("");
  function field<K extends keyof EditableJob>(key: K, value: EditableJob[K]) { setJob((current) => ({ ...current, [key]: value })); }
  function addLocation() { const next = locationInput.trim(); if (next && !job.locations.includes(next)) field("locations", [...job.locations, next]); setLocationInput(""); }
  function review(name: string) { return job.needs_review.includes(name) ? <span className="review-badge">โปรดตรวจ</span> : null; }

  return <div className="grid-two review-grid admin-editor-grid"><div className="source-image-wrap">{imageUrl ? <img className="source-image" src={imageUrl} alt="ภาพต้นฉบับประกาศงาน" /> : <div className="image-empty">โหลดภาพต้นฉบับไม่ได้</div>}<p className="muted">ภาพต้นฉบับ</p></div>
    <form action={formAction} className="stack review-form"><input type="hidden" name="payload" value={JSON.stringify(job)} readOnly />
      {state.error && <p className="alert alert-error" role="alert">{state.error}</p>}{state.success && <p className="alert alert-success" role="status">{state.success}</p>}
      <section className="panel"><h2>แหล่งที่มาของประกาศ</h2><div className="form-grid"><label className="field"><span>ประเภทแหล่งที่มา</span><select value={job.source_type} onChange={(e) => field("source_type", e.target.value as EditableJob["source_type"])}>{sourceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Field label="ชื่อแหล่งที่มา" value={job.source_detail} onChange={(value) => field("source_detail", value)} /><Field label="ลิงก์ต้นทาง" value={job.source_url} type="url" onChange={(value) => field("source_url", value)} /></div></section>
      <section className="panel"><h2>ข้อมูลงาน</h2><div className="form-grid">
        <Field label="ตำแหน่งงาน" value={job.position} required badge={review("position")} onChange={(value) => field("position", value ?? "")} />
        <Field label="นายจ้าง" value={job.employer} badge={review("employer")} onChange={(value) => field("employer", value)} />
        <label className="field span-two"><span>ลักษณะงาน / คุณสมบัติ {review("work_type")}</span><textarea rows={4} value={job.work_type ?? ""} onChange={(e) => field("work_type", e.target.value || null)} /></label>
        <label className="field span-two"><span>รายละเอียดงาน {review("description")}</span><textarea rows={5} value={job.description ?? ""} onChange={(e) => field("description", e.target.value || null)} /></label>
        <fieldset className="field span-two salary-field"><legend>เงินเดือน {review("salary_type")}</legend><div className="radio-row">{([["range", "ระบุช่วง"], ["negotiable", "ตามตกลง"], ["unspecified", "ไม่ระบุ"]] as const).map(([type, label]) => <label className="radio-option" key={type}><input type="radio" name="salary" checked={job.salary_type === type} onChange={() => setJob({ ...job, salary_type: type, salary_min: type === "range" ? job.salary_min : null, salary_max: type === "range" ? job.salary_max : null, salary_unit: type === "range" ? job.salary_unit : null })} />{label}</label>)}</div>{job.salary_type === "range" && <div className="form-grid salary-inputs"><Field label="ต่ำสุด (บาท)" type="number" value={job.salary_min?.toString() ?? null} onChange={(v) => field("salary_min", v ? Number(v) : null)} /><Field label="สูงสุด (บาท)" type="number" value={job.salary_max?.toString() ?? null} onChange={(v) => field("salary_max", v ? Number(v) : null)} /><label className="field"><span>หน่วยค่าจ้าง</span><select value={job.salary_unit ?? ""} onChange={(e) => field("salary_unit", (e.target.value || null) as EditableJob["salary_unit"])}><option value="">เลือกหน่วย</option><option value="monthly">ต่อเดือน</option><option value="daily">ต่อวัน</option><option value="hourly">ต่อชั่วโมง</option><option value="other">อื่นๆ</option></select></label></div>}</fieldset>
        <div className="field span-two"><span>สถานที่ทำงาน {review("locations")}</span><div className="chips">{job.locations.map((location) => <span className="chip" key={location}>{location}<button type="button" aria-label={`ลบ ${location}`} onClick={() => field("locations", job.locations.filter((item) => item !== location))}>×</button></span>)}</div><div className="inline-add"><input value={locationInput} onChange={(e) => setLocationInput(e.target.value)} placeholder="เพิ่มจังหวัดหรือสาขา" /><button className="button button-secondary" type="button" onClick={addLocation}>เพิ่ม</button></div></div>
        <EducationField value={job.education} badge={review("education")} onChange={(value) => field("education", value)} />
        <Field label="วันปิดรับสมัคร" type="date" value={job.deadline} badge={review("deadline")} onChange={(value) => field("deadline", value)} />
        <Field label="อายุต่ำสุด" type="number" value={job.min_age?.toString() ?? null} onChange={(value) => field("min_age", value ? Number(value) : null)} />
        <Field label="อายุสูงสุด" type="number" value={job.max_age?.toString() ?? null} onChange={(value) => field("max_age", value ? Number(value) : null)} />
        <Field label="โทรศัพท์สมัครงาน" value={job.contact.phone} badge={review("contact.phone")} onChange={(value) => field("contact", { ...job.contact, phone: value })} />
        <Field label="Line ID" value={job.contact.line_id} badge={review("contact.line_id")} onChange={(value) => field("contact", { ...job.contact, line_id: value })} />
      </div></section>
      <button className="button jobs-share-button admin-save" disabled={pending}>{pending ? "กำลังบันทึก…" : "บันทึกการแก้ไข"}</button>
    </form>
  </div>;
}

function Field({ label, value, onChange, type = "text", required = false, badge }: { label: string; value: string | null; onChange: (value: string | null) => void; type?: string; required?: boolean; badge?: React.ReactNode }) {
  return <label className="field"><span>{label} {badge}</span><input type={type} value={value ?? ""} required={required} min={type === "number" ? 0 : undefined} onChange={(e) => onChange(e.target.value || null)} /></label>;
}
