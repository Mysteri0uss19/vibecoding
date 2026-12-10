import Link from "next/link";
import { requireReviewer } from "@/lib/admin-auth";
import { createJobImageUrl } from "@/lib/supabase/storage-admin";
import AdminHeader from "./admin-header";

const PAGE_SIZE = 12;
const statuses = ["pending", "approved", "rejected", "hidden"] as const;
const statusLabels: Record<string, string> = { pending: "รอตรวจ", approved: "อนุมัติแล้ว", rejected: "ปฏิเสธ", hidden: "ซ่อน" };
type JobRow = { id: string; position: string; employer: string | null; status: string; created_at: string; locations: string[]; source_detail: string | null; image_path: string; approved_by_name: string | null };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }
function dateLabel(value: string) { return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, user, isAdmin } = await requireReviewer();
  const params = await searchParams;
  const visibleStatuses = isAdmin ? statuses : ["pending"] as const;
  const status = visibleStatuses.find((item) => item === first(params.status)) ?? "pending";
  const page = Math.max(1, Math.min(100, Number(first(params.page)) || 1));
  const [listResult, ...countResults] = await Promise.all([
    supabase.from("job_postings").select("id,position,employer,status,created_at,locations,source_detail,image_path,approved_by_name", { count: "exact" })
      .eq("status", status).order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    ...visibleStatuses.map((item) => supabase.from("job_postings").select("id", { count: "exact", head: true }).eq("status", item)),
  ]);
  const { data, error, count } = listResult;
  const counts = Object.fromEntries(visibleStatuses.map((item, index) => [item, countResults[index]?.count ?? 0])) as Record<string, number>;
  const rows = (data ?? []) as JobRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const jobs = await Promise.all(rows.map(async (job) => ({ ...job, imageUrl: await createJobImageUrl(job.image_path) })));

  const { data: currentProfile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const userName = currentProfile?.display_name || (typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : typeof user.user_metadata.name === "string" ? user.user_metadata.name : user.email?.split("@")[0] ?? "แอดมิน");
  return <main className="admin-page"><AdminHeader name={userName} email={user.email ?? ""} isAdmin={isAdmin} />
    <div className="admin-container"><div className="admin-title-row"><div><p className="eyebrow">{isAdmin ? "ADMIN DASHBOARD" : "STAFF REVIEW"}</p><h1>{isAdmin ? "ภาพรวมสำหรับผู้ดูแล" : "คิวตรวจประกาศงาน"}</h1><p className="muted">{isAdmin ? "จัดการ ตรวจสอบ และติดตามประกาศงานในระบบ" : "ตรวจข้อมูลและพิจารณาประกาศที่รออนุมัติ"}</p></div><span className="admin-count">{Object.values(counts).reduce((sum, value) => sum + value, 0).toLocaleString("th-TH")} ประกาศ</span></div>
      <section className="admin-stat-grid" aria-label="ภาพรวมสถานะประกาศ">{visibleStatuses.map((item) => <Link key={item} href={`/admin?status=${item}`} className={`admin-stat-card stat-${item} ${item === status ? "selected" : ""}`}><span>{statusLabels[item]}</span><strong>{counts[item].toLocaleString("th-TH")}</strong><small>ประกาศ</small></Link>)}</section>
      <div className="admin-list-heading"><div><h2>รายการประกาศ</h2><p className="muted">{statusLabels[status]} · {total.toLocaleString("th-TH")} รายการ</p></div></div>
      <nav className="admin-tabs" aria-label="กรองสถานะ">{visibleStatuses.map((item) => <Link key={item} href={`/admin?status=${item}`} className={`admin-tab ${item === status ? "active" : ""}`}>{statusLabels[item]} <span>{counts[item]}</span></Link>)}</nav>
      {error ? <div className="admin-empty"><h2>โหลดรายการไม่สำเร็จ</h2><p>ตรวจสอบการเชื่อมต่อฐานข้อมูลแล้วลองรีเฟรชหน้า</p></div>
        : jobs.length === 0 ? <div className="admin-empty"><span>✓</span><h2>{status === "pending" ? "ไม่มีประกาศรอตรวจ" : `ไม่มีประกาศสถานะ${statusLabels[status]}`}</h2><p>เมื่อมีรายการใหม่ ระบบจะแสดงไว้ในหน้านี้</p></div>
          : <div className="admin-job-list">{jobs.map((job) => <article className="admin-job-card" key={job.id}><div className="admin-job-thumb">{job.imageUrl ? <img src={job.imageUrl} alt={`ภาพประกาศ ${job.position}`} /> : <span>ไม่มีภาพ</span>}</div><div className="admin-job-info"><div className="admin-job-heading"><div><span className={`status-pill status-${job.status}`}>{statusLabels[job.status] ?? job.status}</span><h2>{job.position}</h2><p>{job.employer || "ไม่ระบุนายจ้าง"}</p>{job.approved_by_name && <p className="approval-audit">อนุมัติโดย {job.approved_by_name}</p>}</div><span className="muted">{dateLabel(job.created_at)}</span></div><div className="job-tags">{(job.locations ?? []).slice(0, 4).map((location) => <span className="job-tag" key={location}>{location}</span>)}{job.source_detail && <span className="job-tag">{job.source_detail}</span>}</div><Link className="button jobs-share-button" href={`/admin/${job.id}`}>เปิดตรวจและแก้ไข</Link></div></article>)}</div>}
      {pages > 1 && <nav className="pagination">{page > 1 ? <Link href={`/admin?status=${status}&page=${page - 1}`}>← ก่อนหน้า</Link> : <span className="disabled">← ก่อนหน้า</span>}<span>หน้า {page} / {pages}</span>{page < pages ? <Link href={`/admin?status=${status}&page=${page + 1}`}>ถัดไป →</Link> : <span className="disabled">ถัดไป →</span>}</nav>}
    </div>
  </main>;
}
