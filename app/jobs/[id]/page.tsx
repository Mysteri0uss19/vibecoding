import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/app/settings/actions";

type Job = {
  id: string; position: string; employer: string | null; description: string | null;
  image_path: string; source_type: string | null; source_detail: string | null; source_url: string | null;
  locations: string[]; salary_type: string; salary_min: number | null; salary_max: number | null; salary_unit: string | null;
  education: string | null; min_age: number | null; max_age: number | null; work_type: string | null;
  contact: { phone: string | null; line_id: string | null } | null; deadline: string | null; created_at: string;
  approved_by_name: string | null;
};

const sourceLabels: Record<string, string> = { government: "หน่วยงานรัฐ", facebook_page: "เฟซบุ๊กเพจ", line_group: "กลุ่มไลน์", company_website: "เว็บไซต์บริษัท", notice: "ป้ายประกาศ", other: "อื่นๆ" };
const unitLabels: Record<string, string> = { monthly: "ต่อเดือน", daily: "ต่อวัน", hourly: "ต่อชั่วโมง", other: "ตามประกาศ" };
function dateLabel(date: string) { return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric" }).format(new Date(date)); }

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle() : { data: null };
  const userName = profile?.display_name || (typeof user?.user_metadata.full_name === "string" ? user.user_metadata.full_name : typeof user?.user_metadata.name === "string" ? user.user_metadata.name : user?.email?.split("@")[0] ?? "ผู้ใช้งาน");
  const { data, error } = await supabase.from("job_postings").select("*").eq("id", id).eq("status", "approved").maybeSingle();
  if (error || !data) notFound();
  const job = data as unknown as Job;
  job.locations = (job.locations ?? []).filter((location) => location === "สงขลา");
  const imageUrl = `/api/jobs/${job.id}/image`;
  const safeSourceUrl = (() => {
    if (!job.source_url) return null;
    try {
      const parsed = new URL(job.source_url);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
    } catch {
      return null;
    }
  })();
  const salary = job.salary_type === "unspecified" ? "ไม่ระบุเงินเดือน"
    : job.salary_type === "negotiable" ? "ตามตกลง"
      : `${new Intl.NumberFormat("th-TH").format(job.salary_min ?? 0)}${job.salary_min !== job.salary_max ? `–${new Intl.NumberFormat("th-TH").format(job.salary_max ?? 0)}` : ""} บาท${unitLabels[job.salary_unit ?? ""] ? ` ${unitLabels[job.salary_unit ?? ""]}` : ""}`;

  return <main className="detail-page">
    <header className="jobs-header"><Link href="/" className="jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><div className="jobs-header-actions">{user ? <><Link className="jobs-account-link" href="/settings" title={`บัญชีที่เข้าสู่ระบบ: ${userName}`}><span className="jobs-account-avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span><span className="jobs-account-name">{userName}</span></Link><form action={signOutAction}><button className="button job-outline-button jobs-logout-button" type="submit">ออกจากระบบ</button></form></> : <Link className="button job-outline-button" href="/login">เข้าสู่ระบบ</Link>}<Link className="button jobs-share-button header-share-button" href="/upload"><span aria-hidden="true" className="header-share-icon">↑</span><span>แชร์ประกาศงาน</span></Link></div></header>
    <div className="detail-container"><Link href="/" className="back-link">← กลับไปหน้าค้นหางาน</Link>
      <article className="detail-card"><div className="detail-heading"><div><p className="eyebrow">ประกาศงานที่อนุมัติแล้ว</p><h1>{job.position}</h1><p className="detail-employer">{job.employer || "ไม่ระบุนายจ้าง"}</p></div><span className={`salary-badge ${job.salary_type === "range" ? "salary-range" : job.salary_type === "negotiable" ? "salary-negotiable" : "salary-unknown"}`}>{salary}</span></div>
        {imageUrl && <figure className="detail-image"><img src={imageUrl} alt={`ภาพต้นฉบับประกาศงาน ${job.position}`} /><figcaption>ภาพต้นฉบับประกาศงาน</figcaption></figure>}
        <div className="detail-columns"><section className="detail-section"><h2>รายละเอียดงาน</h2><p className="description-text">{job.description || "ไม่มีรายละเอียดเพิ่มเติม"}</p></section>
          <section className="detail-section"><h2>ข้อมูลประกาศ</h2><dl className="detail-list"><div><dt>สถานที่ทำงาน</dt><dd>{job.locations?.length ? job.locations.join(" · ") : "ไม่ระบุ"}</dd></div><div><dt>วุฒิการศึกษา</dt><dd>{job.education || "ไม่ระบุ"}</dd></div><div><dt>อายุ</dt><dd>{job.min_age ?? "ไม่จำกัด"}–{job.max_age ?? "ไม่จำกัด"} ปี</dd></div><div><dt>ลักษณะงาน</dt><dd>{job.work_type || "ไม่ระบุ"}</dd></div><div><dt>วันปิดรับสมัคร</dt><dd>{job.deadline ? dateLabel(job.deadline) : "ไม่ระบุ"}</dd></div><div><dt>ลงประกาศเมื่อ</dt><dd>{dateLabel(job.created_at)}</dd></div><div><dt>ตรวจสอบและอนุมัติโดย</dt><dd>{job.approved_by_name || "เจ้าหน้าที่ JobSnap"}</dd></div></dl></section>
          <section className="detail-section"><h2>แหล่งที่มาและการสมัคร</h2><dl className="detail-list"><div><dt>แหล่งที่มา</dt><dd>{job.source_detail || sourceLabels[job.source_type ?? ""] || "ไม่ระบุ"}</dd></div>{safeSourceUrl && <div><dt>ลิงก์ต้นทาง</dt><dd><a href={safeSourceUrl} target="_blank" rel="noreferrer">เปิดประกาศต้นทาง ↗</a></dd></div>}{job.contact?.phone && <div><dt>โทรศัพท์สมัครงาน</dt><dd><a href={`tel:${job.contact.phone}`}>{job.contact.phone}</a></dd></div>}{job.contact?.line_id && <div><dt>Line ID</dt><dd>{job.contact.line_id}</dd></div>}</dl></section>
        </div>
      </article>
      <div className="detail-actions">{imageUrl && <a className="button job-outline-button" href={imageUrl} target="_blank" rel="noreferrer">เปิดภาพต้นฉบับ</a>}<Link className="button jobs-share-button" href="/">กลับไปค้นหางาน</Link></div>
    </div>
  </main>;
}
