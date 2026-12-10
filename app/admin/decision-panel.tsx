"use client";

import { useActionState } from "react";
import { approveJobAction, hideJobAction, rejectJobAction, type AdminActionState } from "./actions";

const initial: AdminActionState = {};
export default function DecisionPanel({ id, status }: { id: string; status: string }) {
  const [approveState, approveAction, approving] = useActionState(approveJobAction, initial);
  const [rejectState, rejectAction, rejecting] = useActionState(rejectJobAction, initial);
  const [hideState, hideAction, hiding] = useActionState(hideJobAction, initial);
  return <section className="admin-decision panel"><div><p className="eyebrow">ดำเนินการ</p><h2>จัดการสถานะประกาศ</h2><p className="muted">สถานะปัจจุบัน: {status}</p></div>
    {approveState.error && <p className="alert alert-error" role="alert">{approveState.error}</p>}{approveState.success && <p className="alert alert-success" role="status">{approveState.success}</p>}
    <form action={approveAction}><input type="hidden" name="id" value={id} /><button className="button admin-approve" disabled={approving}>{approving ? "กำลังอนุมัติ…" : "อนุมัติประกาศ"}</button></form>
    {rejectState.error && <p className="alert alert-error" role="alert">{rejectState.error}</p>}{rejectState.success && <p className="alert alert-success" role="status">{rejectState.success}</p>}
    <form action={rejectAction} className="stack"><input type="hidden" name="id" value={id} /><label className="field"><span>เหตุผลที่ปฏิเสธ (จำเป็น)</span><textarea name="reason" minLength={3} maxLength={1000} required rows={3} placeholder="ระบุเหตุผลให้ผู้ส่งประกาศทราบ" /></label><button className="button admin-reject" disabled={rejecting}>{rejecting ? "กำลังปฏิเสธ…" : "ปฏิเสธพร้อมเหตุผล"}</button></form>
    {hideState.error && <p className="alert alert-error" role="alert">{hideState.error}</p>}{hideState.success && <p className="alert alert-success" role="status">{hideState.success}</p>}
    <form action={hideAction}><input type="hidden" name="id" value={id} /><button className="button admin-hide" disabled={hiding}>{hiding ? "กำลังซ่อน…" : "ซ่อนประกาศ"}</button></form>
  </section>;
}
