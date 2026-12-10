import Link from "next/link";
import { notFound } from "next/navigation";
import { requireReviewer } from "@/lib/admin-auth";
import { createJobImageUrl } from "@/lib/supabase/storage-admin";
import JobEditor, { type EditableJob } from "../job-editor";
import DecisionPanel from "../decision-panel";
import AdminHeader from "../admin-header";

type JobRecord = {
  id: string; image_path: string; source_type: string | null; source_detail: string | null; source_url: string | null;
  position: string; employer: string | null; description: string | null; locations: string[]; salary_type: string;
  salary_min: number | null; salary_max: number | null; salary_unit: string | null; education: string | null;
  min_age: number | null; max_age: number | null; work_type: string | null; contact: unknown;
  deadline: string | null; needs_review: string[]; created_at: string; status: string; reject_reason: string | null; approved_by_name: string | null;
};
const sourceTypes = ["government", "facebook_page", "line_group", "company_website", "notice", "other"] as const;
function normalize(value: string | null) { return (value ?? "").trim().toLocaleLowerCase("th-TH").replace(/\s+/g, " "); }
function dateLabel(value: string) { return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium" }).format(new Date(value)); }

export default async function AdminEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, isAdmin } = await requireReviewer(`/admin/${id}`);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { data, error } = await supabase.from("job_postings").select("*").eq("id", id).maybeSingle();
  if (error || !data) notFound();
  const job = data as unknown as JobRecord;
  const imageUrl = await createJobImageUrl(job.image_path, 600);
  const sourceType = sourceTypes.includes(job.source_type as (typeof sourceTypes)[number]) ? job.source_type as EditableJob["source_type"] : "other";
  const contactValue = job.contact && typeof job.contact === "object" ? job.contact as { phone?: unknown; line_id?: unknown } : {};
  const initialJob: EditableJob = {
    id: job.id, image_path: job.image_path, source_type: sourceType,
    source_detail: job.source_detail, source_url: job.source_url,
    position: job.position, employer: job.employer,
    description: job.description, locations: job.locations ?? [], salary_type: job.salary_type as EditableJob["salary_type"],
    salary_min: job.salary_min, salary_max: job.salary_max, salary_unit: job.salary_unit as EditableJob["salary_unit"],
    education: job.education, min_age: job.min_age, max_age: job.max_age,
    work_type: job.work_type, contact: {
      phone: typeof contactValue.phone === "string" ? contactValue.phone : null,
      line_id: typeof contactValue.line_id === "string" ? contactValue.line_id : null,
    },
    deadline: job.deadline, needs_review: job.needs_review ?? [],
  };
  const date = new Date(job.created_at);
  const from = new Date(date.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(date.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: candidates } = await supabase.from("job_postings").select("id,position,employer,status,created_at")
    .neq("id", id).gte("created_at", from).lte("created_at", to).limit(250);
  const duplicates = (candidates ?? []).filter((candidate) =>
    normalize(candidate.position) === normalize(job.position) &&
    normalize(candidate.employer) !== "" && normalize(candidate.employer) === normalize(job.employer),
  );

  const { data: currentProfile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const userName = currentProfile?.display_name || (typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : typeof user.user_metadata.name === "string" ? user.user_metadata.name : user.email?.split("@")[0] ?? "แอดมิน");
  return <main className="admin-page"><AdminHeader name={userName} email={user.email ?? ""} backHref="/admin" isAdmin={isAdmin} />
    <div className="admin-container"><div className="admin-title-row"><div><p className="eyebrow">ตรวจประกาศ · {dateLabel(job.created_at)}</p><h1>{job.position}</h1><p className="muted">สถานะปัจจุบัน: {job.status}{job.approved_by_name ? ` · อนุมัติโดย ${job.approved_by_name}` : ""}</p></div><span className={`status-pill status-${job.status}`}>{job.status}</span></div>
      {job.reject_reason && <p className="alert alert-error">เหตุผลที่ปฏิเสธก่อนหน้า: {job.reject_reason}</p>}
      {duplicates.length > 0 && <section className="duplicate-warning"><div><strong>อาจเป็นประกาศซ้ำ</strong><p>พบประกาศตำแหน่งและนายจ้างเดียวกัน ภายในช่วง 30 วัน</p></div><ul>{duplicates.slice(0, 5).map((item) => <li key={item.id}><Link href={`/admin/${item.id}`}>{item.position} · {item.employer} · {dateLabel(item.created_at)} · {item.status}</Link></li>)}</ul></section>}
      <JobEditor initialJob={initialJob} imageUrl={imageUrl} />
      <DecisionPanel id={job.id} status={job.status} />
    </div>
  </main>;
}
