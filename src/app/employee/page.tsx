"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MonthCalendar } from "@/components/month-calendar";
import {
  EMPLOYEE_BOOKING_FIRST_HOUR,
  EMPLOYEE_BOOKING_LAST_START_HOUR,
  localDateKey,
  pad2,
  slotMatchesLocalHour,
  startOfMonth,
} from "@/lib/calendar";

type SlotRow = {
  id: string;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  remaining: number;
};

type ReservationRow = {
  id: string;
  note: string | null;
  createdAt: string;
  slot: { id: string; startAt: string; endAt: string };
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

function hourRangeLabel(startHour: number) {
  return `${pad2(startHour)}:00 – ${pad2(startHour + 1)}:00`;
}

const BOOKING_HOURS = Array.from(
  { length: EMPLOYEE_BOOKING_LAST_START_HOUR - EMPLOYEE_BOOKING_FIRST_HOUR + 1 },
  (_, i) => EMPLOYEE_BOOKING_FIRST_HOUR + i,
);

export default function EmployeeHomePage() {
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [noteBySlot, setNoteBySlot] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);

  const [cursorMonth, setCursorMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | null>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  });

  const slotsByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of slots) {
      const key = localDateKey(new Date(s.startAt));
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [slots]);

  const visibleSlots = useMemo(() => {
    if (!selectedDate) {
      return [...slots].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    }
    const key = localDateKey(selectedDate);
    return slots
      .filter((s) => localDateKey(new Date(s.startAt)) === key)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }, [slots, selectedDate]);

  const { hourCells, otherDaySlots } = useMemo(() => {
    if (!selectedDate) {
      return { hourCells: [] as { hour: number; slot: SlotRow | null }[], otherDaySlots: [] as SlotRow[] };
    }
    const day = selectedDate;
    const hourCellsInner = BOOKING_HOURS.map((hour) => {
      const slot = visibleSlots.find((s) => slotMatchesLocalHour(s, day, hour)) ?? null;
      return { hour, slot };
    });
    const matched = new Set(
      hourCellsInner.map((c) => c.slot?.id).filter((id): id is string => Boolean(id)),
    );
    const other = visibleSlots.filter((s) => !matched.has(s.id));
    return { hourCells: hourCellsInner, otherDaySlots: other };
  }, [selectedDate, visibleSlots]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sRes, rRes] = await Promise.all([fetch("/api/slots"), fetch("/api/reservations")]);
      if (!sRes.ok || !rRes.ok) {
        setError("목록을 불러오지 못했습니다.");
        return;
      }
      const sJson = (await sRes.json()) as { slots: SlotRow[] };
      const rJson = (await rRes.json()) as { reservations: ReservationRow[] };
      setSlots(sJson.slots);
      setReservations(rJson.reservations);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mySlotIds = new Set(reservations.map((r) => r.slot.id));

  function selectDay(date: Date) {
    const normalized = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    setSelectedDate(normalized);
    setCursorMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function goPrevMonth() {
    const cy = cursorMonth.getFullYear();
    const cm = cursorMonth.getMonth();
    setCursorMonth(new Date(cy, cm - 1, 1));
  }

  function goNextMonth() {
    const cy = cursorMonth.getFullYear();
    const cm = cursorMonth.getMonth();
    setCursorMonth(new Date(cy, cm + 1, 1));
  }

  function goThisMonth() {
    const n = new Date();
    setCursorMonth(startOfMonth(n));
    selectDay(n);
  }

  async function book(slotId: string) {
    setBookingId(slotId);
    setError(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId, note: noteBySlot[slotId] || undefined }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "예약에 실패했습니다.");
        return;
      }
      setNoteBySlot((prev) => ({ ...prev, [slotId]: "" }));
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setBookingId(null);
    }
  }

  async function cancelReservation(id: string) {
    if (!confirm("예약을 취소할까요?")) return;
    setError(null);
    try {
      const res = await fetch(`/api/reservations/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("취소에 실패했습니다.");
        return;
      }
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    }
  }

  function renderSlotRow(slot: SlotRow) {
    const mine = mySlotIds.has(slot.id);
    const full = slot.remaining <= 0;
    return (
      <li
        key={slot.id}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-medium text-slate-900">{formatRange(slot.startAt, slot.endAt)}</p>
            <p className="mt-1 text-xs text-slate-500">
              남은 인원 {slot.remaining} / 정원 {slot.capacity}
            </p>
          </div>
          {mine ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              내 예약
            </span>
          ) : full ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              마감
            </span>
          ) : (
            <button
              type="button"
              disabled={bookingId === slot.id}
              onClick={() => void book(slot.id)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {bookingId === slot.id ? "예약 중…" : "예약하기"}
            </button>
          )}
        </div>
        {!mine && !full ? (
          <label className="mt-3 block text-xs font-medium text-slate-600">
            메모 (선택)
            <input
              value={noteBySlot[slot.id] ?? ""}
              onChange={(e) => setNoteBySlot((prev) => ({ ...prev, [slot.id]: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-900"
              placeholder="미팅 목적 등"
              maxLength={500}
            />
          </label>
        ) : null}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <MonthCalendar
          cursorMonth={cursorMonth}
          onPrevMonth={goPrevMonth}
          onNextMonth={goNextMonth}
          onToday={goThisMonth}
          selectedDate={selectedDate}
          onSelectDate={selectDay}
          getDayBadgeCount={(key) => slotsByDay.get(key) ?? 0}
          loading={loading}
        />

        <section className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">예약 가능 일정</h2>
              <p className="mt-1 text-sm text-slate-600">
                날짜를 고른 뒤 <span className="font-medium">9시~18시</span> 사이{" "}
                <span className="font-medium">1시간 단위</span>로 열린 시간만 예약할 수 있습니다. 비서님이 같은
                구간(예: 10:00–11:00)으로 일정을 열어 두어야 합니다.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                전체 일정
              </button>
            </div>
          </div>

          {selectedDate ? (
            <p className="mt-2 text-sm font-medium text-slate-800">
              {selectedDate.toLocaleDateString("ko-KR", {
                year: "numeric",
                month: "long",
                day: "numeric",
                weekday: "long",
              })}
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-slate-800">전체 날짜 (목록)</p>
          )}

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">불러오는 중…</p>
          ) : error ? (
            <p className="mt-4 text-sm text-red-600">{error}</p>
          ) : !selectedDate ? (
            visibleSlots.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                열린 일정이 없습니다. 비서님께 문의해 주세요.
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">{visibleSlots.map((slot) => renderSlotRow(slot))}</ul>
            )
          ) : (
            <div className="mt-4 space-y-6">
              {visibleSlots.length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  이 날은 아직 열린 일정이 없습니다. 아래는 9시~18시(1시간 단위) 칸이며, 비서님이 일정을 열면 예약할 수
                  있습니다.
                </p>
              ) : null}

              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  시간 선택 (9:00 – 18:00, 1시간 단위)
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  날짜를 바꾸려면 왼쪽 달력에서 다른 날을 누르세요.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {hourCells.map(({ hour, slot }) => {
                    const label = hourRangeLabel(hour);
                    if (!slot) {
                      return (
                        <div
                          key={hour}
                          className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500"
                        >
                          <p className="font-medium tabular-nums text-slate-600">{label}</p>
                          <p className="mt-1 text-xs">열리지 않음</p>
                        </div>
                      );
                    }
                    const mine = mySlotIds.has(slot.id);
                    const full = slot.remaining <= 0;
                    return (
                      <div
                        key={hour}
                        className={[
                          "rounded-lg border px-3 py-3 text-sm",
                          mine
                            ? "border-emerald-200 bg-emerald-50"
                            : full
                              ? "border-slate-200 bg-slate-100"
                              : "border-blue-200 bg-white shadow-sm",
                        ].join(" ")}
                      >
                        <p className="font-medium tabular-nums text-slate-900">{label}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          정원 {slot.capacity} · 남음 {slot.remaining}
                        </p>
                        <div className="mt-2">
                          {mine ? (
                            <span className="text-xs font-medium text-emerald-800">내 예약</span>
                          ) : full ? (
                            <span className="text-xs font-medium text-slate-600">마감</span>
                          ) : (
                            <button
                              type="button"
                              disabled={bookingId === slot.id}
                              onClick={() => void book(slot.id)}
                              className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              {bookingId === slot.id ? "예약 중…" : "예약하기"}
                            </button>
                          )}
                        </div>
                        {!mine && !full ? (
                          <label className="mt-2 block text-xs font-medium text-slate-600">
                            메모
                            <input
                              value={noteBySlot[slot.id] ?? ""}
                              onChange={(e) =>
                                setNoteBySlot((prev) => ({ ...prev, [slot.id]: e.target.value }))
                              }
                              className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              placeholder="선택"
                              maxLength={500}
                            />
                          </label>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {otherDaySlots.length > 0 ? (
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">기타 일정 (1시간 단위 아님)</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    여러 시간이 묶인 일정은 아래에서 예약할 수 있습니다.
                  </p>
                  <ul className="mt-3 flex flex-col gap-3">
                    {otherDaySlots.map((slot) => renderSlotRow(slot))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">내 예약</h2>
        {reservations.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">아직 예약이 없습니다.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {reservations.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"
              >
                <div>
                  <p className="font-medium text-slate-800">{formatRange(r.slot.startAt, r.slot.endAt)}</p>
                  {r.note ? <p className="mt-0.5 text-xs text-slate-500">{r.note}</p> : null}
                </div>
                <button
                  type="button"
                  onClick={() => void cancelReservation(r.id)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  취소
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
