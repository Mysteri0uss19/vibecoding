"use client";

import { ChangeEvent, DragEvent, FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { ExtractedJob } from "@/lib/extract";
import EducationField from "@/app/education-field";

const MAX_BYTES = 10 * 1024 * 1024;
const MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const sourceOptions = [
  ["government", "หน่วยงานรัฐ"], ["facebook_page", "เฟซบุ๊กเพจ"], ["line_group", "กลุ่มไลน์"],
  ["company_website", "เว็บไซต์บริษัท"], ["notice", "ป้ายประกาศ"], ["other", "อื่นๆ"],
] as const;

export default function UploadPage({ initialName, email }: { initialName: string; email: string }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [job, setJob] = useState<ExtractedJob | null>(null);
  const [sourceType, setSourceType] = useState<(typeof sourceOptions)[number][0]>("other");
  const [sourceDetail, setSourceDetail] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [locationInput, setLocationInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [published, setPublished] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      setUserId(data.user?.id ?? null);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [supabase]);

  useEffect(() => {
    if (!file) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function acceptFile(next: File | undefined) {
    setError(""); setSuccess(""); setPublished(false); setJob(null); setUploadedPath(null);
    if (!next) return;
    if (!MIME_TYPES.includes(next.type)) { setFile(null); setError("รองรับเฉพาะภาพ JPG, PNG และ WebP"); return; }
    if (next.size > MAX_BYTES) { setFile(null); setError("ภาพต้องมีขนาดไม่เกิน 10 MB"); return; }
    setFile(next);
  }

  async function readImage() {
    if (!file || !userId) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("job-images").upload(path, file, {
        contentType: file.type, upsert: false,
      });
      if (uploadError) throw new Error("อัปโหลดภาพไม่สำเร็จ ตรวจสอบการตั้งค่า Storage แล้วลองใหม่");
      setUploadedPath(path);
      const response = await fetch("/api/extract", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "อ่านภาพไม่สำเร็จ กรุณาลองใหม่");
      const result = payload.data as ExtractedJob;
      setJob(result);
      setSourceDetail((current) => current || result.publisher || "");
      setSuccess("อ่านข้อมูลจากภาพแล้ว กรุณาตรวจและแก้ไขก่อนส่งประกาศ");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เกิดข้อผิดพลาด กรุณาลองใหม่");
    } finally { setBusy(false); }
  }

  function setField<K extends keyof ExtractedJob>(key: K, value: ExtractedJob[K]) {
    setJob((current) => current ? { ...current, [key]: value } : current);
  }

  function addLocation() {
    const name = locationInput.trim();
    if (name && job && !job.locations.includes(name)) setField("locations", [...job.locations, name]);
    setLocationInput("");
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!job || !uploadedPath || !userId) return;
    if (!job.position?.trim()) { setError("กรุณาระบุตำแหน่งงาน"); return; }
    if (sourceUrl.trim()) {
      try {
        const protocol = new URL(sourceUrl.trim()).protocol;
        if (protocol !== "http:" && protocol !== "https:") throw new Error();
      } catch {
        setError("ลิงก์ต้นทางต้องขึ้นต้นด้วย http:// หรือ https://"); return;
      }
    }
    if (job.salary_type === "range" && (job.salary_min === null || job.salary_max === null || !job.salary_unit)) {
      setError("กรุณากรอกช่วงเงินเดือนและหน่วยให้ครบ"); return;
    }
    setBusy(true); setError(""); setSuccess("");
    const { error: saveError } = await supabase.from("job_postings").insert({
      uploaded_by: userId, status: "pending", image_path: uploadedPath,
      source_type: sourceType, source_detail: sourceDetail.trim() || job.publisher,
      source_url: sourceUrl.trim() || null, position: job.position.trim(), employer: job.employer,
      description: job.description, locations: job.locations, salary_type: job.salary_type,
      salary_min: job.salary_type === "range" ? job.salary_min : null,
      salary_max: job.salary_type === "range" ? job.salary_max : null,
      salary_unit: job.salary_type === "range" ? job.salary_unit : null,
      education: job.education, min_age: job.min_age, max_age: job.max_age,
      work_type: job.work_type, contact: job.contact, deadline: job.deadline,
      needs_review: job.needs_review,
    });
    setBusy(false);
    if (saveError) { setError("บันทึกประกาศไม่สำเร็จ กรุณาตรวจข้อมูลแล้วลองใหม่"); return; }
    setSuccess("ส่งประกาศให้ทีมงานตรวจสอบแล้ว สถานะเป็นรอตรวจ");
    setPublished(true);
    setFile(null); setJob(null); setUploadedPath(null);
  }

  async function signOut() { await supabase.auth.signOut(); router.push("/login"); }
  function onDrop(event: DragEvent<HTMLLabelElement>) { event.preventDefault(); acceptFile(event.dataTransfer.files[0]); }

  if (loading) return <main className="page-wrap"><p role="status">กำลังตรวจสอบบัญชีผู้ใช้…</p></main>;
  if (!userId) return <main className="page-wrap"><section className="panel"><h1>ต้องเข้าสู่ระบบก่อน</h1><p>เข้าสู่ระบบเพื่อส่งภาพประกาศงานและบันทึกข้อมูล</p><Link className="button button-primary" href="/login">ไปหน้าเข้าสู่ระบบ</Link></section></main>;

  return <main className="page-wrap">
    <header className="topbar"><Link className="brand" href="/">JobSnap</Link><div className="topbar-actions"><Link className="upload-account" href="/settings" title={email}><span className="jobs-account-avatar" aria-hidden="true">{initialName.slice(0, 1).toUpperCase()}</span><span>{initialName}</span></Link><Link className="button button-quiet" href="/my-jobs">ประกาศของฉัน</Link><span className="muted">ส่งประกาศงาน</span><button className="button button-quiet" onClick={signOut}>ออกจากระบบ</button></div></header>
    <section className="intro upload-intro"><p className="eyebrow">ลงประกาศงาน · JOBSNAP</p><h1>เปลี่ยนภาพประกาศเป็นข้อมูลงาน</h1><p>อัปโหลดภาพ ให้ระบบช่วยอ่าน แล้วตรวจทานก่อนส่งให้ทีมงานตรวจสอบ</p></section>
    <ol className="upload-steps" aria-label="ขั้นตอนการส่งประกาศ">{["เลือกภาพ", "ตรวจข้อมูล", "ส่งให้ตรวจสอบ"].map((label, index) => { const activeStep = published ? 3 : job ? 2 : 1; const step = index + 1; return <li key={label} className={step < activeStep ? "complete" : step === activeStep ? "current" : ""} aria-current={step === activeStep ? "step" : undefined}><span>{step < activeStep ? "✓" : step}</span><strong>{label}</strong></li>; })}</ol>
    <section className="panel upload-panel"><div className="section-heading"><div><h2>1. เลือกภาพประกาศ</h2><p>ไฟล์ JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB</p></div></div>
      <div className="grid-two upload-grid">
        <label className="dropzone" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          {previewUrl ? <img className="preview-image" src={previewUrl} alt="ตัวอย่างภาพประกาศที่เลือก" /> : <span className="drop-content"><span className="upload-icon">↑</span><strong>ลากภาพมาวางที่นี่</strong><span>หรือเลือกภาพจากอุปกรณ์</span></span>}
          <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e: ChangeEvent<HTMLInputElement>) => acceptFile(e.target.files?.[0])} />
        </label>
        <div className="stack">
          <label className="field"><span>ประเภทแหล่งที่มา</span><select value={sourceType} onChange={(e) => setSourceType(e.target.value as typeof sourceType)}>{sourceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field"><span>ชื่อเพจ / หน่วยงาน / แหล่งประกาศ</span><input value={sourceDetail} onChange={(e) => setSourceDetail(e.target.value)} placeholder="เช่น เพจหางานจังหวัด…" /></label>
          <label className="field"><span>ลิงก์ประกาศ (ถ้ามี)</span><input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" /></label>
          <button className="button button-primary button-full" disabled={!file || busy} onClick={readImage}>{busy ? "กำลังอัปโหลดและอ่านภาพ…" : "อ่านข้อมูลจากภาพ"}</button>
        </div>
      </div>
    </section>

    {error && <p className="alert alert-error" role="alert">{error}</p>}
    {success && <p className="alert alert-success" role="status">{success}</p>}
    {!job && !busy && <section className="empty-state"><span className="empty-icon">✦</span><h2>พร้อมเริ่มตรวจประกาศ</h2><p>เลือกภาพด้านบน แล้วกด “อ่านข้อมูลจากภาพ” ระบบจะแสดงแบบฟอร์มให้ตรวจทาน</p></section>}
    {busy && !job && <section className="empty-state" role="status"><span className="spinner"/><h2>กำลังเตรียมข้อมูล</h2><p>อัปโหลดภาพและอ่านรายละเอียด อาจใช้เวลาสักครู่</p></section>}

    {job && <section className="panel review-panel"><div className="section-heading"><div><p className="eyebrow">2. ตรวจข้อมูล</p><h2>ตรวจและแก้ไขประกาศ</h2><p>ช่องที่ยังไม่แน่ใจจะแสดงป้าย “โปรดตรวจ”</p></div></div>
      <div className="grid-two review-grid"><div className="source-image-wrap">{previewUrl ? <img className="source-image" src={previewUrl} alt="ภาพต้นฉบับประกาศงาน" /> : <div className="image-empty">ไม่มีภาพตัวอย่าง</div>}<p className="muted">ภาพต้นฉบับ</p></div>
      <form className="stack review-form" onSubmit={publish}>
        <div className="form-grid">
          <Field label="ตำแหน่งงาน" value={job.position} required review={job.needs_review.includes("position")} onChange={(v) => setField("position", v)} />
          <Field label="นายจ้าง" value={job.employer} review={job.needs_review.includes("employer")} onChange={(v) => setField("employer", v)} />
          <Field label="ผู้เผยแพร่ประกาศ" value={job.publisher} review={job.needs_review.includes("publisher")} onChange={(v) => setField("publisher", v)} />
          <Field label="ลักษณะงาน" value={job.work_type} review={job.needs_review.includes("work_type")} onChange={(v) => setField("work_type", v)} />
          <label className="field span-two"><span>รายละเอียดงาน {job.needs_review.includes("description") && <ReviewBadge />}</span><textarea rows={4} value={job.description ?? ""} onChange={(e) => setField("description", e.target.value || null)} /></label>
          <fieldset className="field span-two salary-field"><legend>รูปแบบเงินเดือน</legend><div className="radio-row">{([["range", "ระบุช่วง"], ["negotiable", "ตามตกลง"], ["unspecified", "ไม่ระบุ"]] as const).map(([value, label]) => <label className="radio-option" key={value}><input type="radio" name="salary" checked={job.salary_type === value} onChange={() => setJob({ ...job, salary_type: value, salary_min: value === "range" ? job.salary_min : null, salary_max: value === "range" ? job.salary_max : null, salary_unit: value === "range" ? job.salary_unit : null })} />{label}</label>)}</div>
            {job.salary_type === "range" && <div className="form-grid salary-inputs"><label className="field"><span>ต่ำสุด (บาท)</span><input type="number" min="0" value={job.salary_min ?? ""} onChange={(e) => setField("salary_min", e.target.value ? Number(e.target.value) : null)} /></label><label className="field"><span>สูงสุด (บาท)</span><input type="number" min="0" value={job.salary_max ?? ""} onChange={(e) => setField("salary_max", e.target.value ? Number(e.target.value) : null)} /></label><label className="field"><span>หน่วยค่าจ้าง</span><select value={job.salary_unit ?? ""} onChange={(e) => setField("salary_unit", (e.target.value || null) as ExtractedJob["salary_unit"])}><option value="">เลือกหน่วย</option><option value="monthly">ต่อเดือน</option><option value="daily">ต่อวัน</option><option value="hourly">ต่อชั่วโมง</option><option value="other">อื่นๆ</option></select></label></div>}
          </fieldset>
          <div className="field span-two"><span>สถานที่ทำงาน {job.needs_review.includes("locations") && <ReviewBadge />}</span><div className="chips">{job.locations.map((location) => <span className="chip" key={location}>{location}<button type="button" aria-label={`ลบ ${location}`} onClick={() => setField("locations", job.locations.filter((item) => item !== location))}>×</button></span>)}</div><div className="inline-add"><input value={locationInput} onChange={(e) => setLocationInput(e.target.value)} placeholder="เพิ่มจังหวัดหรือสาขา" /><button className="button button-secondary" type="button" onClick={addLocation}>เพิ่ม</button></div></div>
          <EducationField value={job.education} badge={job.needs_review.includes("education") ? <ReviewBadge /> : null} onChange={(v) => setField("education", v)} />
          <Field label="วันปิดรับสมัคร" value={job.deadline} type="date" review={job.needs_review.includes("deadline")} onChange={(v) => setField("deadline", v)} />
          <Field label="อายุต่ำสุด" value={job.min_age?.toString() ?? null} type="number" review={job.needs_review.includes("min_age")} onChange={(v) => setField("min_age", v ? Number(v) : null)} />
          <Field label="อายุสูงสุด" value={job.max_age?.toString() ?? null} type="number" review={job.needs_review.includes("max_age")} onChange={(v) => setField("max_age", v ? Number(v) : null)} />
          <Field label="โทรศัพท์สมัครงาน" value={job.contact.phone} review={job.needs_review.includes("contact.phone")} onChange={(v) => setField("contact", { ...job.contact, phone: v })} />
          <Field label="Line ID" value={job.contact.line_id} review={job.needs_review.includes("contact.line_id")} onChange={(v) => setField("contact", { ...job.contact, line_id: v })} />
        </div>
        <div className="submit-row"><p className="muted">เมื่อส่งแล้ว ประกาศจะเป็นสถานะรอตรวจสอบ</p><button className="button button-primary" disabled={busy}>{busy ? "กำลังบันทึก…" : "ส่งประกาศให้ตรวจสอบ"}</button></div>
      </form></div>
    </section>}
    <footer className="footer-note">ข้อมูลติดต่อจะยังไม่แสดงต่อสาธารณะจนกว่าประกาศจะได้รับอนุมัติ</footer>
  </main>;
}

function ReviewBadge() { return <span className="review-badge">โปรดตรวจ</span>; }
function Field({ label, value, onChange, review, type = "text", required = false }: { label: string; value: string | null; onChange: (value: string | null) => void; review?: boolean; type?: string; required?: boolean }) {
  return <label className="field"><span>{label} {review && <ReviewBadge />}</span><input type={type} value={value ?? ""} required={required} min={type === "number" ? 0 : undefined} onChange={(e) => onChange(e.target.value || null)} /></label>;
}
