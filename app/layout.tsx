import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import ThemeToggle from "./theme-toggle";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "JobSnap",
  description: "แพลตฟอร์มค้นหาและจัดการประกาศงาน",
  icons: { icon: "/jobsnap-mark.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body className={notoSansThai.variable}>{children}<ThemeToggle /></body>
    </html>
  );
}
