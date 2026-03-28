"use client";

import { useCallback, useEffect, useState } from "react";

type Row = {
  id: string;
  department: string;
  attendeeCount: number;
  purpose: string;
  createdAt: string;
  slot: { id: string; startAt: string; endAt: string };
  user: { id: string; email: string; name: string };
};

function formatRange(startIso: string, endIso: string) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const opt: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  };
  return `${s.toLocaleString("ko-KR", opt)} — ${e.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`;
}

export default function SecretaryReservationsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/reservations");
      if (!res.ok) {
        setError("목록을 불러오지 못했습니다.");
        return;
      }
      const data = (await res.json()) as { reservations: Row[] };
      setRows(data.reservations);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(id: string) {
    if (!confirm("이 예약을 삭제할까요?")) return;
    const res = await fetch(`/api/reservations/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setError("삭제에 실패했습니다.");
      return;
    }
    await load();
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">전체 예약 현황</h1>
        <p className="mt-1 text-sm text-slate-600">직원별 예약을 확인하고 필요 시 삭제할 수 있습니다.</p>
      </div>
      {loading ? (
        <p className="text-sm text-slate-500">불러오는 중…</p>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          등록된 예약이 없습니다.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">{formatRange(r.slot.startAt, r.slot.endAt)}</p>
                  <p className="mt-1 text-slate-700">
                    {r.user.name} <span className="text-slate-500">({r.user.email})</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    부서 {r.department} · 인원 {r.attendeeCount}명 · 목적 {r.purpose}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(r.id)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
