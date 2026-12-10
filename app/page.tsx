import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/app/settings/actions";

const PAGE_SIZE = 9;
const salaryOptions = [
  { value: "", label: "ทุกระดับ" },
  { value: "10000", label: "10,000 บาทขึ้นไป" },
  { value: "15000", label: "15,000 บาทขึ้นไป" },
  { value: "20000", label: "20,000 บาทขึ้นไป" },
];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type JobRow = {
  id: string; image_path: string; position: string; employer: string | null;
  salary_type: "range" | "negotiable" | "unspecified"; salary_min: number | null; salary_max: number | null; salary_unit: string | null;
  locations: string[]; education: string | null; min_age: number | null; max_age: number | null;
  work_type: string | null; source_type: string | null; source_detail: string | null; created_at: string;
};

function value(params: Record<string, string | string[] | undefined>, key: string) {
  const item = params[key];
  return Array.isArray(item) ? item[0] ?? "" : item ?? "";
}
function intValue(input: string, min: number, max: number): number | null {
  if (!/^\d{1,7}$/.test(input)) return null;
  const number = Number(input);
  return number >= min && number <= max ? number : null;
}
function sourceLabel(type: string | null) {
  const labels: Record<string, string> = { government: "หน่วยงานรัฐ", facebook_page: "เฟซบุ๊กเพจ", line_group: "กลุ่มไลน์", company_website: "เว็บไซต์บริษัท", notice: "ป้ายประกาศ", other: "อื่นๆ" };
  return type ? labels[type] ?? "แหล่งประกาศ" : "แหล่งประกาศ";
}
function dateLabel(date: string) {
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(new Date(date));
}
function salaryLabel(job: JobRow) {
  if (job.salary_type === "unspecified") return { text: "ไม่ระบุเงินเดือน", kind: "salary-unknown" };
  if (job.salary_type === "negotiable") return { text: "ตามตกลง", kind: "salary-negotiable" };
  const unit = job.salary_unit === "monthly" ? "เดือน" : job.salary_unit === "daily" ? "วัน" : job.salary_unit === "hourly" ? "ชั่วโมง" : "";
  const min = new Intl.NumberFormat("th-TH").format(job.salary_min ?? 0);
  const max = new Intl.NumberFormat("th-TH").format(job.salary_max ?? 0);
  return { text: `${min}${job.salary_min !== job.salary_max ? `–${max}` : ""} บาท${unit ? `/ ${unit}` : ""}`, kind: "salary-range" };
}
function queryString(params: Record<string, string>, overrides: Record<string, string>) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, ...overrides })) if (value) next.set(key, value);
  return `/?${next.toString()}`;
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const q = value(raw, "q").trim().slice(0, 100);
  const salaryMin = intValue(value(raw, "salary_min"), 0, 1_000_000);
  const includeUnspecified = value(raw, "include_unspecified") === "1" || salaryMin === null;
  const location = value(raw, "location").trim().slice(0, 80);
  const education = value(raw, "education").trim().slice(0, 80);
  const age = intValue(value(raw, "age"), 15, 100);
  const workType = value(raw, "work_type").trim().slice(0, 60);
  const onlySalary = value(raw, "only_salary") === "1";
  const newDays = value(raw, "new_days") === "7" ? 7 : null;
  const sort = ["newest", "oldest", "salary"].includes(value(raw, "sort")) ? value(raw, "sort") : "newest";
  const page = Math.max(1, Math.min(500, intValue(value(raw, "page"), 1, 500) ?? 1));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role,display_name").eq("id", user.id).maybeSingle()
    : { data: null };
  const isAdmin = profile?.role === "admin";
  const userName = profile?.display_name || (typeof user?.user_metadata.full_name === "string" ? user.user_metadata.full_name : typeof user?.user_metadata.name === "string" ? user.user_metadata.name : user?.email?.split("@")[0]);
  const { data, error, count } = await supabase.rpc("search_approved_jobs", {
    p_query: q || null,
    p_salary_min: salaryMin,
    p_include_unspecified: includeUnspecified,
    p_location: location || null,
    p_education: education || null,
    p_age: age,
    p_work_type: workType || null,
    p_only_salary: onlySalary,
    p_new_days: newDays,
    p_sort: sort,
    p_page_size: PAGE_SIZE,
    p_page_offset: (page - 1) * PAGE_SIZE,
  }, { count: "exact" }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const jobs = (data ?? []) as JobRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const jobsWithImages = jobs.map((job) => ({ ...job, imageUrl: `/api/jobs/${job.id}/image` }));
  const queryState: Record<string, string> = {
    q, salary_min: value(raw, "salary_min"), include_unspecified: includeUnspecified ? "1" : "",
    location, education, age: value(raw, "age"), work_type: workType, only_salary: onlySalary ? "1" : "",
    new_days: newDays ? "7" : "", sort,
  };

  return <main className="jobs-page">
    <header className="jobs-header"><Link href="/" className="jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><div className="jobs-header-actions">{user && <><Link className="jobs-account-link" href="/settings" title={`บัญชีที่เข้าสู่ระบบ: ${userName}`}><span className="jobs-account-avatar" aria-hidden="true">{userName?.slice(0, 1).toUpperCase() || "U"}</span><span className="jobs-account-name">{userName || "ผู้ใช้งาน"}</span></Link><Link className="button job-outline-button jobs-my-jobs-link" href="/my-jobs"><span className="desktop-label">ประกาศของฉัน</span><span className="mobile-label">ของฉัน</span></Link><form action={signOutAction}><button className="button job-outline-button jobs-logout-button" type="submit">ออกจากระบบ</button></form></>}{isAdmin && <Link className="button job-outline-button jobs-admin-link" href="/admin"><span className="desktop-label">Dashboard แอดมิน</span><span className="mobile-label">แอดมิน</span></Link>}<Link className="button jobs-share-button header-share-button" href="/upload"><span aria-hidden="true" className="header-share-icon">↑</span><span>แชร์ประกาศงาน</span></Link>{!user && <Link className="button job-outline-button" href="/login">เข้าสู่ระบบ</Link>}</div></header>
    <section className="jobs-hero"><div className="jobs-container"><div className="jobs-hero-top"><div className="jobs-hero-copy"><span className="hero-kicker"><span aria-hidden="true">⌖</span> พื้นที่ให้บริการ · จังหวัดสงขลา</span><h1>หางานที่ใช่<br /><span>ใกล้บ้านคุณ</span></h1><p className="jobs-subtitle">รวมประกาศงานในจังหวัดสงขลาไว้ในที่เดียว พร้อมภาพต้นฉบับและแหล่งที่มาให้ตรวจสอบ</p><div className="hero-highlights"><span><i aria-hidden="true">⌕</i> ค้นหาง่าย</span><span><i aria-hidden="true">✓</i> ตรวจสอบที่มาได้</span><span><i aria-hidden="true">⌖</i> งานในสงขลา</span></div></div><div className="hero-visual" aria-label="ภาพประกอบการตรวจสอบประกาศงาน"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="hero-spark spark-one">✦</div><div className="hero-spark spark-two">✦</div><div className="hero-document"><div className="hero-document-top"><span className="hero-doc-logo">J</span><span>JOB SNAPSHOT</span><span className="hero-doc-check">✓</span></div><div className="hero-poster"><span className="hero-poster-pin">⌖</span><strong>งานในสงขลา</strong><small>ประกาศพร้อมแหล่งที่มา</small><div className="hero-poster-lines"><i/><i/><i/></div></div><div className="hero-document-bottom"><span className="hero-doc-dot"/> ภาพต้นฉบับตรวจสอบได้</div></div><div className="hero-float-note"><span>✓</span><div><strong>ตรวจสอบได้</strong><small>ทุกประกาศมีที่มา</small></div></div><div className="hero-count-note"><span aria-hidden="true">▤</span><div><strong>{total.toLocaleString("th-TH")}</strong><small>ประกาศที่ตรงกับตัวกรอง</small></div></div></div></div>
      <form className="search-form" action="/" method="get"><label className="search-box"><span aria-hidden="true">⌕</span><input name="q" defaultValue={q} placeholder="พิมพ์ตำแหน่ง เช่น บัญชี, ช่าง, ขับรถ" aria-label="ค้นหาตำแหน่ง นายจ้าง หรือลักษณะงาน" /></label><button className="button jobs-search-button" type="submit">ค้นหา</button></form>
      <nav className="quick-filters" aria-label="ตัวกรองด่วน">
        <span className="quick-chip active" aria-label="พื้นที่ค้นหา: จังหวัดสงขลา">จังหวัดสงขลา</span>
        <Link className={`quick-chip ${workType.includes("ประจำ") ? "active" : ""}`} href={queryString(queryState, { work_type: workType.includes("ประจำ") ? "" : "ประจำ", page: "" })}>งานประจำ</Link>
        <Link className={`quick-chip ${workType.includes("พาร์ทไทม์") ? "active" : ""}`} href={queryString(queryState, { work_type: workType.includes("พาร์ทไทม์") ? "" : "พาร์ทไทม์", page: "" })}>พาร์ทไทม์</Link>
        <Link className={`quick-chip ${onlySalary ? "active" : ""}`} href={queryString(queryState, { only_salary: onlySalary ? "" : "1", page: "" })}>ระบุเงินเดือน</Link>
        <Link className={`quick-chip ${newDays ? "active" : ""}`} href={queryString(queryState, { new_days: newDays ? "" : "7", page: "" })}>ใหม่ใน 7 วัน</Link>
      </nav>
      <div className="hero-trust-row"><span><i>✓</i> ภาพประกาศต้นฉบับ</span><span><i>✓</i> ตรวจสอบแหล่งที่มาได้</span><span><i>✓</i> ค้นหาเฉพาะสงขลา</span></div>
    </div></section>

    <div className="jobs-container jobs-layout">
      <aside className="filter-card"><h2>ตัวกรองเพิ่มเติม</h2><form action="/" method="get" className="filter-form">
        {q && <input type="hidden" name="q" value={q} />}
        {workType && <input type="hidden" name="work_type" value={workType} />}
        {onlySalary && <input type="hidden" name="only_salary" value="1" />}
        {newDays && <input type="hidden" name="new_days" value="7" />}
        <fieldset className="filter-fieldset"><legend>เงินเดือนขั้นต่ำ</legend>{salaryOptions.map((option) => <label className="filter-radio" key={option.value}><input type="radio" name="salary_min" value={option.value} defaultChecked={value(raw, "salary_min") === option.value} />{option.label}</label>)}
          <label className="filter-check"><input type="checkbox" name="include_unspecified" value="1" defaultChecked={includeUnspecified} />รวมประกาศที่ไม่ระบุเงินเดือน</label></fieldset>
        <div className="filter-label"><span>พื้นที่ประกาศ</span><div className="location-fixed"><span aria-hidden="true">⌖</span> จังหวัดสงขลาเท่านั้น</div></div>
        <label className="filter-label">วุฒิการศึกษา<input name="education" defaultValue={education} placeholder="เช่น ปวช., ปริญญาตรี" /></label>
        <label className="filter-label">อายุของฉัน<input name="age" inputMode="numeric" type="number" min="15" max="100" defaultValue={value(raw, "age")} placeholder="เช่น 28" /></label>
        <button className="button filter-submit" type="submit">ใช้ตัวกรอง</button>
        <Link className="filter-clear" href="/">ล้างตัวกรอง</Link>
      </form></aside>

      <section className="jobs-results" aria-live="polite"><div className="results-toolbar"><p>{error ? "โหลดประกาศไม่สำเร็จ" : `พบ ${total.toLocaleString("th-TH")} ตำแหน่ง`}</p><form action="/" method="get" className="sort-form">{Object.entries(queryState).filter(([key, v]) => v && key !== "sort").map(([key, v]) => <input key={key} type="hidden" name={key} value={v} />)}<label htmlFor="sort">เรียงตาม</label><select id="sort" name="sort" defaultValue={sort}><option value="newest">ใหม่ล่าสุด</option><option value="oldest">เก่าที่สุด</option><option value="salary">เงินเดือนสูงสุด</option></select><button className="sort-submit" type="submit">ใช้</button></form></div>
        {error ? <div className="jobs-empty"><h2>ยังโหลดประกาศไม่ได้</h2><p>ตรวจสอบการเชื่อมต่อ Supabase และรัน migration 004 เวอร์ชันล่าสุด แล้วลองใหม่</p><Link className="button jobs-share-button" href="/">ลองอีกครั้ง</Link></div>
          : jobsWithImages.length === 0 ? <div className="jobs-empty"><span className="empty-search-icon">⌕</span><h2>ยังไม่พบประกาศที่ตรงกับเงื่อนไข</h2><p>ลองเปลี่ยนคำค้นหาหรือล้างตัวกรอง หรือช่วยแบ่งปันประกาศงานในจังหวัดสงขลา</p><div className="empty-actions"><Link className="button filter-submit" href="/">ล้างตัวกรอง</Link><Link className="button jobs-share-button" href="/upload">แชร์ประกาศงาน</Link></div></div>
          : <div className="job-list">{jobsWithImages.map((job) => { const salary = salaryLabel(job); const locations = (job.locations ?? []).filter((item) => item === "สงขลา"); const isNew = Date.now() - new Date(job.created_at).getTime() < 7 * 24 * 60 * 60 * 1000; return <article className="job-card" key={job.id}>
              <div className="job-thumb">{job.imageUrl ? <img src={job.imageUrl} alt={`ภาพประกาศ ${job.position}`} /> : <div className="thumb-placeholder"><span>JobSnap</span><small>ภาพประกาศ</small></div>}</div>
              <div className="job-card-main"><div className="job-title-row"><div>{isNew && <span className="new-badge">ใหม่</span>}<h2><Link href={`/jobs/${job.id}`}>{job.position}</Link></h2><p className="job-employer">{job.employer || "ไม่ระบุนายจ้าง"}</p></div><span className={`salary-badge ${salary.kind}`}>{salary.text}</span></div>
                <div className="job-tags">{locations.slice(0, 3).map((item) => <span className="job-tag" key={item}>{item}</span>)}{locations.length > 3 && <span className="job-tag">+{locations.length - 3} จังหวัด</span>}{job.education && <span className="job-tag">{job.education}</span>}{job.min_age !== null || job.max_age !== null ? <span className="job-tag">อายุ {job.min_age ?? "ไม่จำกัด"}–{job.max_age ?? "ไม่จำกัด"} ปี</span> : null}{job.work_type && <span className="job-tag">{job.work_type}</span>}</div>
                <div className="job-card-footer"><p>แหล่งที่มา: {job.source_detail || sourceLabel(job.source_type)} · {dateLabel(job.created_at)}</p><div className="job-actions">{job.imageUrl && <a className="button job-outline-button" href={job.imageUrl} target="_blank" rel="noreferrer">ภาพต้นฉบับ</a>}<Link className="button jobs-share-button" href={`/jobs/${job.id}`}>ดูรายละเอียด</Link></div></div>
              </div>
            </article>; })}</div>}
        {!error && pages > 1 && <nav className="pagination" aria-label="เปลี่ยนหน้าประกาศ">{page > 1 ? <Link href={queryString(queryState, { page: String(page - 1) })}>← ก่อนหน้า</Link> : <span className="disabled">← ก่อนหน้า</span>}<span>หน้า {page} / {pages}</span>{page < pages ? <Link href={queryString(queryState, { page: String(page + 1) })}>ถัดไป →</Link> : <span className="disabled">ถัดไป →</span>}</nav>}
      </section>
    </div>
    <footer className="jobs-footer"><span>JobSnap · รวมประกาศงานที่มีภาพต้นฉบับและแหล่งที่มา</span><Link href="/login">เข้าสู่ระบบ</Link></footer>
  </main>;
}
