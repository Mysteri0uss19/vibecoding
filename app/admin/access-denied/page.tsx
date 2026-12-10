import Link from "next/link";

export default function AdminAccessDeniedPage() {
  return <main className="admin-page"><header className="admin-header"><Link href="/" className="jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><span className="admin-label">ตรวจสอบสิทธิ์ผู้ใช้</span></header>
    <div className="admin-container"><section className="admin-empty"><span aria-hidden="true">!</span><h1>บัญชีนี้ยังไม่มีสิทธิ์ตรวจประกาศ</h1><p>ให้แอดมินเปิดสิทธิ์ “เจ้าหน้าที่ตรวจประกาศ” ในหน้า “จัดการผู้ใช้และเจ้าหน้าที่” หรือกำหนดแอดมินคนแรกใน Supabase</p>
      <div className="admin-sql-help"><p>ใช้เฉพาะตอนกำหนดแอดมินคนแรก: ใน Supabase เปิด SQL Editor แล้วเปลี่ยนอีเมลเป็นบัญชีที่เชื่อถือได้</p><pre><code>{`insert into public.profiles (id, role)
select id, 'admin' from auth.users
where email = 'your-email@example.com'
on conflict (id) do update set role = 'admin';`}</code></pre></div>
      <p>จากนั้นออกจากระบบแล้วเข้าสู่ระบบใหม่ หรือรีเฟรชหน้า</p><div className="detail-actions"><Link className="button job-outline-button" href="/">กลับหน้าค้นหางาน</Link><Link className="button jobs-share-button" href="/login?next=%2Fadmin">เข้าสู่ระบบอีกครั้ง</Link></div></section></div>
  </main>;
}
