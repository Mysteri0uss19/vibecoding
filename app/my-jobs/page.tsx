import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/app/settings/actions";

const PAGE_SIZE = 12;
const statuses = ["pending", "approved", "rejected"] as const;
const labels: Record<(typeof statuses)[number], string> = { pending: "รอตรวจ", approved: "อนุมัติ", rejected: "ปฏิเสธ" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type MyJobRow = { id: string; position: string; employer: string | null; status: string; created_at: string; updated_at: string; locations: string[]; source_detail: string | null; reject_reason: string | null; image_path: string };
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }
function dateLabel(value: string) { return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export default async function MyJobsPage({ searchParams }: { searchParams: SearchParams }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fmy-jobs");
  const params = await searchParams;
  const status = statuses.find((item) => item === first(params.status)) ?? "pending";
  const page = Math.max(1, Math.min(500, Number(first(params.page)) || 1));
  const [listResult, ...countResults] = await Promise.all([
    supabase.from("job_postings")
      .select("id,position,employer,status,created_at,updated_at,locations,source_detail,reject_reason,image_path")
      .eq("uploaded_by", user.id).eq("status", status)
      .order("created_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    ...statuses.map((item) => supabase.from("job_postings").select("id", { count: "exact", head: true }).eq("uploaded_by", user.id).eq("status", item)),
  ]);
  const { data, error, count } = listResult;
  const jobs = ((data ?? []) as MyJobRow[]).map((job) => ({ ...job, imageUrl: `/api/jobs/${job.id}/image` }));
  const counts = Object.fromEntries(statuses.map((item, index) => [item, countResults[index]?.count ?? 0])) as Record<(typeof statuses)[number], number>;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const name = profile?.display_name || (typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : typeof user.user_metadata.name === "string" ? user.user_metadata.name : user.email?.split("@")[0] ?? "ผู้ใช้งาน");

  return <main className="jobs-page my-jobs-page">
    <header className="jobs-header"><Link href="/" className="jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><div className="jobs-header-actions"><Link className="jobs-account-link" href="/settings"><span className="jobs-account-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="jobs-account-name">{name}</span></Link><form action={signOutAction}><button className="button job-outline-button jobs-logout-button" type="submit">ออกจากระบบ</button></form><Link className="button jobs-share-button header-share-button" href="/upload"><span aria-hidden="true" className="header-share-icon">↑</span><span>ส่งประกาศงาน</span></Link></div></header>
    <div className="jobs-container my-jobs-container"><Link href="/" className="back-link">← กลับหน้าค้นหางาน</Link>
      <div className="my-jobs-heading"><div><p className="hero-kicker">บัญชีของฉัน</p><h1>ประกาศงานของฉัน</h1><p>ติดตามผลการตรวจสอบประกาศที่ส่งเข้ามา</p></div><Link className="button jobs-share-button" href="/upload">+ ส่งประกาศใหม่</Link></div>
      <nav className="my-jobs-tabs" aria-label="กรองสถานะประกาศ">{statuses.map((item) => <Link key={item} href={`/my-jobs?status=${item}`} className={`my-jobs-tab ${item === status ? "active" : ""}`}>{labels[item]} <span>{counts[item].toLocaleString("th-TH")}</span></Link>)}</nav>
      {error ? <section className="my-jobs-empty"><h2>โหลดประกาศไม่สำเร็จ</h2><p>กรุณาลองโหลดหน้าใหม่อีกครั้ง</p></section>
        : jobs.length === 0 ? <section className="my-jobs-empty"><span aria-hidden="true">▤</span><h2>{status === "pending" ? "ยังไม่มีประกาศที่รอตรวจ" : `ยังไม่มีประกาศที่${labels[status]}`}</h2><p>{status === "pending" ? "ประกาศที่คุณส่งจะปรากฏที่นี่หลังส่งให้ทีมงานตรวจสอบ" : "เมื่อมีประกาศในสถานะนี้ จะแสดงรายการให้ตรวจสอบที่นี่"}</p>{status === "pending" && <Link className="button jobs-share-button" href="/upload">ส่งประกาศงาน</Link>}</section>
          : <section className="my-jobs-list" aria-label={`ประกาศสถานะ${labels[status]}`}>{jobs.map((job) => <article className="my-job-card" key={job.id}><div className="my-job-thumb">{job.imageUrl ? <img src={job.imageUrl} alt={`ภาพประกาศ ${job.position}`} /> : <span>ไม่มีภาพตัวอย่าง</span>}</div><div className="my-job-content"><div className="my-job-top"><span className={`status-pill status-${job.status}`}>{labels[status]}</span><time dateTime={job.created_at}>ส่งเมื่อ {dateLabel(job.created_at)}</time></div><h2>{job.position}</h2><p className="my-job-employer">{job.employer || "ไม่ระบุนายจ้าง"}</p><div className="job-tags">{(job.locations ?? []).map((location) => <span className="job-tag" key={location}>{location}</span>)}{job.source_detail && <span className="job-tag">{job.source_detail}</span>}</div>
            {status === "rejected" && <div className="my-job-reason"><strong>เหตุผลจากทีมตรวจสอบ</strong><p>{job.reject_reason || "ทีมงานยังไม่ได้ระบุเหตุผล"}</p></div>}
            {status === "approved" && <Link className="button jobs-share-button" href={`/jobs/${job.id}`}>ดูประกาศบนเว็บไซต์</Link>}
          </div></article>)}</section>}
      {totalPages > 1 && <nav className="pagination" aria-label="แบ่งหน้า">{page > 1 ? <Link href={`/my-jobs?status=${status}&page=${page - 1}`}>← ก่อนหน้า</Link> : <span className="disabled">← ก่อนหน้า</span>}<span>หน้า {page} / {totalPages}</span>{page < totalPages ? <Link href={`/my-jobs?status=${status}&page=${page + 1}`}>ถัดไป →</Link> : <span className="disabled">ถัดไป →</span>}</nav>}
    </div>
  </main>;
}
