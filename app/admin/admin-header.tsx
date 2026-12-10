import Link from "next/link";
import { signOutAdminAction } from "./actions";

export default function AdminHeader({ name, email, backHref = "/", isAdmin = false }: { name: string; email: string; backHref?: string; isAdmin?: boolean }) {
  return <header className="admin-header"><Link href="/admin" className="jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><div className="admin-header-right"><div className="admin-user" title={email}><span className="admin-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="admin-user-copy"><strong>{name}</strong><small>{email}</small></span></div><Link className="button admin-light-button" href="/settings">ตั้งค่าบัญชี</Link>{isAdmin && <Link className="button admin-light-button" href="/admin/team">จัดการเจ้าหน้าที่</Link>}<Link className="button admin-light-button" href={backHref}>{backHref === "/" ? "ดูหน้าเว็บ" : "กลับรายการ"}</Link><form action={signOutAdminAction}><button className="button admin-light-button" type="submit">ออกจากระบบ</button></form></div></header>;
}
