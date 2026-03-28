import Link from "next/link";
import { LogoutButton } from "@/components/logout-button";

export default function SecretaryLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/secretary" className="font-semibold text-slate-900">
              캐치본부장 · 비서
            </Link>
            <nav className="flex flex-wrap gap-3 text-sm text-slate-600">
              <Link href="/secretary" className="hover:text-slate-900">
                대시보드
              </Link>
              <Link href="/secretary/slots" className="hover:text-slate-900">
                일정 관리
              </Link>
              <Link href="/secretary/reservations" className="hover:text-slate-900">
                예약 현황
              </Link>
              <Link href="/secretary/users" className="hover:text-slate-900">
                비서 계정
              </Link>
            </nav>
          </div>
          <LogoutButton />
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
    </div>
  );
}
