import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction, updateDisplayNameAction } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function first(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fsettings");
  const [{ data: profile }, params] = await Promise.all([
    supabase.from("profiles").select("display_name,role,can_review_jobs").eq("id", user.id).maybeSingle(),
    searchParams,
  ]);
  const fallbackName = typeof user.user_metadata.full_name === "string"
    ? user.user_metadata.full_name
    : typeof user.user_metadata.name === "string" ? user.user_metadata.name : user.email?.split("@")[0] ?? "ผู้ใช้ JobSnap";
  const role = profile?.role === "admin" ? "ผู้ดูแลระบบ" : profile?.role === "staff" && profile.can_review_jobs ? "เจ้าหน้าที่ตรวจประกาศ" : "ผู้ใช้ทั่วไป";
  const saved = first(params.saved) === "1";
  const error = first(params.error);

  return <main className="page-wrap settings-page">
    <header className="topbar"><Link className="brand" href="/">JobSnap</Link><div className="topbar-actions"><Link className="button button-quiet" href="/my-jobs">ประกาศของฉัน</Link><Link className="button button-quiet" href="/">กลับหน้าค้นหางาน</Link><form action={signOutAction}><button className="button button-quiet" type="submit">ออกจากระบบ</button></form></div></header>
    <section className="intro"><p className="eyebrow">บัญชีของฉัน</p><h1>ตั้งค่าบัญชีผู้ใช้</h1><p>แก้ไขชื่อที่แสดงใน JobSnap และตรวจสอบข้อมูลบัญชีของคุณ</p></section>
    <section className="panel settings-panel">
      <div className="settings-identity"><span className="settings-avatar" aria-hidden="true">{(profile?.display_name || fallbackName).slice(0, 1).toUpperCase()}</span><div><h2>{profile?.display_name || fallbackName}</h2><p>{user.email || "ไม่พบอีเมลบัญชี"}</p></div><span className="settings-role">{role}</span></div>
      {saved && <p className="alert alert-success" role="status">บันทึกชื่อที่แสดงแล้ว</p>}
      {error && <p className="alert alert-error" role="alert">{error === "invalid" ? "ชื่อไม่ถูกต้อง กรุณากรอก 1–80 ตัวอักษร" : "บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"}</p>}
      <form action={updateDisplayNameAction} className="stack settings-form">
        <label className="field"><span>ชื่อที่ต้องการแสดง</span><input name="display_name" defaultValue={profile?.display_name || fallbackName} minLength={1} maxLength={80} required autoComplete="name" /><small>ชื่อนี้จะแสดงแทนอีเมลในส่วนบัญชีผู้ใช้</small></label>
        <label className="field"><span>อีเมล</span><input value={user.email ?? ""} readOnly /><small>อีเมลใช้สำหรับเข้าสู่ระบบและแก้ไขจากหน้านี้ไม่ได้</small></label>
        <div className="settings-actions"><button className="button button-primary" type="submit">บันทึกชื่อ</button></div>
      </form>
    </section>
  </main>;
}
