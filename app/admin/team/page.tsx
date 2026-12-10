import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import AdminHeader from "../admin-header";
import { setReviewerAccessAction } from "../actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type ProfileRow = { id: string; email: string | null; display_name: string | null; role: "user" | "staff" | "admin"; can_review_jobs: boolean; created_at: string };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function AdminTeamPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, user } = await requireAdmin("/admin/team");
  const params = await searchParams;
  const { data: currentProfile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const { data, error } = await supabase.from("profiles")
    .select("id,email,display_name,role,can_review_jobs,created_at")
    .order("created_at", { ascending: false });
  const profiles = (data ?? []) as ProfileRow[];
  const name = currentProfile?.display_name || (typeof user.user_metadata.full_name === "string"
    ? user.user_metadata.full_name
    : typeof user.user_metadata.name === "string"
      ? user.user_metadata.name
      : user.email?.split("@")[0] ?? "แอดมิน");
  const message = first(params.updated) === "1"
    ? { text: "บันทึกสิทธิ์เจ้าหน้าที่แล้ว", kind: "success" }
    : first(params.error) === "save"
      ? { text: "บันทึกไม่สำเร็จ บัญชีอาจไม่มีอยู่หรือเป็นแอดมิน", kind: "error" }
      : first(params.error) === "invalid"
        ? { text: "ข้อมูลบัญชีไม่ถูกต้อง", kind: "error" }
        : null;

  return <main className="admin-page">
    <AdminHeader name={name} email={user.email ?? ""} backHref="/admin" isAdmin />
    <div className="admin-container">
      <div className="admin-title-row"><div><p className="eyebrow">TEAM PERMISSIONS</p><h1>จัดการผู้ใช้และเจ้าหน้าที่</h1><p className="muted">รายชื่อบัญชีที่สมัคร JobSnap และสิทธิ์ตรวจประกาศของแต่ละบัญชี</p></div><span className="admin-count">{profiles.length.toLocaleString("th-TH")} บัญชี</span></div>
      <section className="team-permission-note"><strong>สิทธิ์เจ้าหน้าที่ตรวจประกาศ</strong><p>เจ้าหน้าที่เห็นเฉพาะคิวรอตรวจ แก้ข้อมูล และอนุมัติ ปฏิเสธ หรือซ่อนประกาศได้ แอดมินยังเป็นผู้เดียวที่จัดการสิทธิ์ทีมได้</p></section>
      {message && <p className={`alert ${message.kind === "success" ? "alert-success" : "alert-error"}`} role="status">{message.text}</p>}
      {error ? <section className="admin-empty"><h2>โหลดรายชื่อไม่สำเร็จ</h2><p>ตรวจ migration 007 และสิทธิ์แอดมินใน Supabase แล้วลองใหม่</p></section>
        : profiles.length === 0 ? <section className="admin-empty"><h2>ยังไม่มีบัญชีผู้ใช้</h2><p>เมื่อมีผู้สมัคร JobSnap รายชื่อจะแสดงที่นี่</p><Link className="button jobs-share-button" href="/login?mode=signup">ไปหน้าสมัครสมาชิก</Link></section>
          : <section className="team-list" aria-label="บัญชีผู้ใช้ JobSnap">{profiles.map((profile) => {
            const enabled = profile.role === "staff" && profile.can_review_jobs;
            return <article className="team-row" key={profile.id}>
              <div className="team-account"><span className="admin-avatar" aria-hidden="true">{(profile.display_name?.[0] ?? profile.email?.[0] ?? "?").toUpperCase()}</span><div><strong>{profile.display_name || profile.email || "ไม่พบชื่อบัญชี"}</strong><small>{profile.email || profile.id}</small></div></div>
              <div className="team-role"><span className={`status-pill ${profile.role === "admin" ? "status-approved" : enabled ? "status-pending" : "status-hidden"}`}>{profile.role === "admin" ? "แอดมิน" : enabled ? "เจ้าหน้าที่" : "ผู้ใช้"}</span><small>{profile.role === "admin" ? "สิทธิ์เต็มระบบ" : enabled ? "ตรวจประกาศได้" : "ยังตรวจประกาศไม่ได้"}</small></div>
              {profile.role === "admin" ? <span className="muted team-locked">จัดการผ่านฐานข้อมูล</span> : <form action={setReviewerAccessAction}>
                <input type="hidden" name="user_id" value={profile.id} />
                <input type="hidden" name="can_review_jobs" value={enabled ? "false" : "true"} />
                <button className={`button ${enabled ? "admin-light-button" : "jobs-share-button"}`} type="submit">{enabled ? "ถอนสิทธิ์ตรวจ" : "ให้สิทธิ์ตรวจ"}</button>
              </form>}
            </article>;
          })}</section>}
    </div>
  </main>;
}
