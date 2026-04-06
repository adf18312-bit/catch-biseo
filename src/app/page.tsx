import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";

export default async function HomePage() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (token) {
    const session = await verifyToken(token);
    if (session?.role === "EMPLOYEE") redirect("/employee");
    if (session?.role === "SECRETARY") redirect("/secretary");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-8 px-6 py-16">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">캐치본부장</h1>
        <p className="mt-2 text-slate-600">
          본부장님과의 미팅은 사전 예약 후 확정됩니다. 직원은 가입 후 본부별로 예약하고, 비서는 예약 현황을 확인합니다.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Link
          href="/login"
          className="rounded-xl bg-blue-600 px-4 py-3 text-center font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          로그인
        </Link>
        <Link
          href="/signup"
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-center font-medium text-slate-800 shadow-sm transition hover:bg-slate-50"
        >
          직원 회원가입
        </Link>
      </div>
      <p className="text-center text-xs text-slate-500">
        비서 계정은 관리 화면에서만 추가할 수 있습니다.
      </p>
    </main>
  );
}
