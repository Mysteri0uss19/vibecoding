"use client";

import { useId, useState } from "react";

const educationOptions = [
  "ไม่จำกัดวุฒิ",
  "ประถมศึกษา",
  "มัธยมศึกษาตอนต้น",
  "มัธยมศึกษาตอนปลาย",
  "ประกาศนียบัตรวิชาชีพ (ปวช.)",
  "ประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.) / อนุปริญญา",
  "ปริญญาตรี",
  "ปริญญาโท",
  "ปริญญาเอก",
] as const;

type EducationFieldProps = {
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  badge?: React.ReactNode;
};

export default function EducationField({ value, onChange, label = "วุฒิการศึกษา", badge }: EducationFieldProps) {
  const id = useId();
  const valueIsStandard = educationOptions.some((option) => option === value);
  const [otherSelected, setOtherSelected] = useState(Boolean(value && !valueIsStandard));
  const selected = otherSelected || (value && !valueIsStandard) ? "other" : value ?? "";

  function select(value: string) {
    if (value === "other") {
      setOtherSelected(true);
      if (valueIsStandard) onChange(null);
      return;
    }
    setOtherSelected(false);
    onChange(value || null);
  }

  return <div className="field">
    <label htmlFor={id}><span>{label} {badge}</span></label>
    <select id={id} value={selected} onChange={(event) => select(event.target.value)}>
      <option value="">ไม่ระบุ</option>
      {educationOptions.map((option) => <option key={option} value={option}>{option}</option>)}
      <option value="other">อื่นๆ (ระบุเอง)</option>
    </select>
    {selected === "other" && <input
      type="text"
      value={value ?? ""}
      maxLength={300}
      placeholder="พิมพ์วุฒิหรือคุณสมบัติเฉพาะ"
      aria-label="ระบุวุฒิการศึกษาอื่นๆ"
      onChange={(event) => onChange(event.target.value || null)}
    />}
  </div>;
}
