export default function LoadingJobDetail() {
  return <main className="detail-page" aria-busy="true"><header className="jobs-header"><span className="jobs-brand"><span className="jobs-logo">J</span>JobSnap</span></header><section className="detail-container"><div className="jobs-empty"><span className="spinner"/><h1>กำลังโหลดรายละเอียดงาน…</h1></div></section></main>;
}
