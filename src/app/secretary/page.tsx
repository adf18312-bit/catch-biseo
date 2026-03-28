import Link from "next/link";

export default function SecretaryDashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">비서 관리 화면</h1>
        <p className="mt-1 text-sm text-slate-600">
          미팅 일정을 열고, 예약 현황을 확인하고, 추가 비서 계정을 만듭니다.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/secretary/slots"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/40"
        >
          <h2 className="font-semibold text-slate-900">일정 관리</h2>
          <p className="mt-1 text-sm text-slate-600">본부장님 미팅 가능 시간대 추가·삭제</p>
        </Link>
        <Link
          href="/secretary/reservations"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/40"
        >
          <h2 className="font-semibold text-slate-900">예약 현황</h2>
          <p className="mt-1 text-sm text-slate-600">직원 예약 목록 확인·삭제</p>
        </Link>
        <Link
          href="/secretary/users"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/40 sm:col-span-2"
        >
          <h2 className="font-semibold text-slate-900">비서 계정 추가</h2>
          <p className="mt-1 text-sm text-slate-600">새 비서 계정만 생성 (직원 가입과 분리)</p>
        </Link>
      </div>
    </div>
  );
}
