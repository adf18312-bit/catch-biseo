import Link from "next/link";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim() || "(환경 변수 ALLOWED_EMAIL_DOMAIN 미설정)";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-bold text-slate-900">직원 회원가입</h1>
      <p className="mt-2 text-sm text-slate-600">
        허용 이메일 도메인: <span className="font-mono font-medium text-slate-800">{domain}</span>
      </p>
      <p className="mt-1 text-xs text-slate-500">비서 계정은 회원가입으로 만들 수 없습니다.</p>

      <div className="mt-8">
        <SignupForm />
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        이미 계정이 있나요?{" "}
        <Link href="/login" className="font-medium text-blue-600 hover:underline">
          로그인
        </Link>
      </p>
    </main>
  );
}
