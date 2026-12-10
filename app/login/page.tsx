"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/safe-redirect";

type Mode = "login" | "signup" | "forgot" | "update-password";

export default function LoginPage() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("mode");
    if (["login", "signup", "forgot", "update-password"].includes(requestedMode ?? "")) setMode(requestedMode as Mode);
  }, []);

  function getReturnTo() {
    const requested = new URLSearchParams(window.location.search).get("next");
    return safeRedirectPath(requested, window.location.origin, "/upload");
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
        router.replace(getReturnTo()); router.refresh(); return;
      }
      if (mode === "signup") {
        if (password.length < 8) throw new Error("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
        if (password !== confirmPassword) throw new Error("รหัสผ่านที่กรอกไม่ตรงกัน");
        const callback = `${window.location.origin}/auth/callback?next=${encodeURIComponent(getReturnTo())}`;
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: callback } });
        if (authError) throw new Error("สร้างบัญชีไม่สำเร็จ กรุณาตรวจสอบอีเมลและลองใหม่");
        if (data.session) { router.replace(getReturnTo()); router.refresh(); return; }
        setNotice("สร้างบัญชีแล้ว กรุณายืนยันอีเมลครั้งแรก แล้วจึงเข้าสู่ระบบด้วยอีเมลและรหัสผ่านได้ตามปกติ");
        setMode("login"); return;
      }
      if (mode === "forgot") {
        const callback = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/login?mode=update-password")}`;
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: callback });
        if (authError) throw new Error("ส่งลิงก์รีเซ็ตรหัสผ่านไม่สำเร็จ กรุณาลองใหม่");
        setNotice("ส่งลิงก์ตั้งรหัสผ่านใหม่แล้ว กรุณาตรวจอีเมล"); return;
      }
      if (password.length < 8) throw new Error("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
      if (password !== confirmPassword) throw new Error("รหัสผ่านที่กรอกไม่ตรงกัน");
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) throw new Error("ตั้งรหัสผ่านใหม่ไม่สำเร็จ กรุณาขอลิงก์อีกครั้ง");
      setPassword(""); setConfirmPassword(""); setMode("login"); setNotice("ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบได้เลย");
      router.replace(`/login?next=${encodeURIComponent(getReturnTo())}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เกิดข้อผิดพลาด กรุณาลองใหม่");
    } finally { setBusy(false); }
  }

  async function googleLogin() {
    setBusy(true); setError("");
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(getReturnTo())}` },
    });
    if (authError) { setBusy(false); setError("เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาตรวจการตั้งค่า Supabase Auth"); }
  }

  const title = mode === "login" ? "เข้าสู่ระบบ" : mode === "signup" ? "สร้างบัญชี JobSnap" : mode === "forgot" ? "รีเซ็ตรหัสผ่าน" : "ตั้งรหัสผ่านใหม่";
  const submitLabel = mode === "login" ? "เข้าสู่ระบบ" : mode === "signup" ? "สร้างบัญชี" : mode === "forgot" ? "ส่งลิงก์รีเซ็ตรหัสผ่าน" : "บันทึกรหัสผ่านใหม่";

  return <main className="auth-page jobs-auth-page"><Link href="/" className="jobs-brand auth-jobs-brand"><span className="jobs-logo">J</span><span>JobSnap</span></Link><section className="panel auth-panel">
    <p className="eyebrow">ยินดีต้อนรับ</p><h1>{title}</h1><p className="muted">{mode === "login" ? "เข้าสู่ระบบเพื่อส่งภาพประกาศงานและติดตามรายการของคุณ" : mode === "signup" ? "สมัครครั้งเดียว แล้วเข้าสู่ระบบด้วยอีเมลและรหัสผ่านได้เลย" : mode === "forgot" ? "กรอกอีเมลที่ใช้สมัครเพื่อรับลิงก์ตั้งรหัสผ่านใหม่" : "ตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ"}</p>
    <form className="stack" onSubmit={submit}>
      {mode !== "update-password" && <label className="field"><span>อีเมล</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>}
      {mode !== "forgot" && <label className="field"><span>{mode === "update-password" ? "รหัสผ่านใหม่" : "รหัสผ่าน"}</span><input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="อย่างน้อย 8 ตัวอักษร" /></label>}
      {(mode === "signup" || mode === "update-password") && <label className="field"><span>ยืนยันรหัสผ่าน</span><input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="กรอกรหัสผ่านอีกครั้ง" /></label>}
      <button className="button jobs-search-button button-full" disabled={busy}>{busy ? "กำลังดำเนินการ…" : submitLabel}</button>
    </form>
    {mode === "login" && <button className="auth-text-button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>ลืมรหัสผ่าน?</button>}
    {notice && <p className="alert alert-success" role="status">{notice}</p>}{error && <p className="alert alert-error" role="alert">{error}</p>}
    {mode === "login" && <><div className="divider"><span>หรือ</span></div><button className="button auth-google-button button-full" disabled={busy} onClick={googleLogin}>เข้าสู่ระบบด้วย Google</button><p className="auth-switch">ยังไม่มีบัญชี? <button className="auth-text-button" onClick={() => { setMode("signup"); setError(""); setNotice(""); }}>สมัครสมาชิก</button></p></>}
    {mode !== "login" && <p className="auth-switch"><button className="auth-text-button" onClick={() => { setMode("login"); setError(""); setNotice(""); }}>กลับไปเข้าสู่ระบบ</button></p>}
  </section></main>;
}
