import Link from "next/link";
import { LogoutButton } from "@/components/logout-button";

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-4">
            <Link href="/employee" className="font-semibold text-slate-900">
              캐치본부장
            </Link>
            <nav className="flex gap-3 text-sm text-slate-600">
              <Link href="/employee" className="hover:text-slate-900">
                예약하기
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
