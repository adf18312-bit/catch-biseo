"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await res.json()) as { error?: unknown };
      if (!res.ok) {
        const msg =
          typeof data.error === "string"
            ? data.error
            : "가입에 실패했습니다. 이메일 도메인과 비밀번호(8자 이상)를 확인해 주세요.";
        setError(msg);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        이름
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none ring-blue-500 focus:ring-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        사내 이메일
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none ring-blue-500 focus:ring-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        비밀번호 (8자 이상)
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none ring-blue-500 focus:ring-2"
        />
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="rounded-xl bg-blue-600 py-3 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
      >
        {loading ? "처리 중…" : "가입하기"}
      </button>
      <p className="text-center">
        <Link href="/" className="text-sm text-slate-500 hover:underline">
          ← 처음으로
        </Link>
      </p>
    </form>
  );
}
