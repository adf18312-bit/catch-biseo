"use client";

import { useState } from "react";

export default function SecretaryUsersPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/secretary/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await res.json()) as { error?: unknown };
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "계정 추가에 실패했습니다.");
        return;
      }
      setMessage("비서 계정이 추가되었습니다.");
      setName("");
      setEmail("");
      setPassword("");
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">비서 계정 추가</h1>
        <p className="mt-1 text-sm text-slate-600">
          직원 회원가입과 달리, 비서 계정은 이 화면에서만 만들 수 있습니다.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          이름
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          />
        </label>
        <label className="mt-3 flex flex-col gap-1 text-sm font-medium text-slate-700">
          이메일
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          />
        </label>
        <label className="mt-3 flex flex-col gap-1 text-sm font-medium text-slate-700">
          초기 비밀번호 (8자 이상)
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-900"
          />
        </label>
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
        {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "처리 중…" : "비서 계정 만들기"}
        </button>
      </form>
    </div>
  );
}
