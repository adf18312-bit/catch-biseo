import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "캐치본부장",
  description: "본부장님 미팅 예약 — 사내 전용",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
