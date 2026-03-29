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

type BookingForm = {
  department: string;
  attendeeCount: string;
  purpose: string;
};

type ReservationRow = {
  id: string;
  department: string;
  attendeeCount: number;
  purpose: string;
  createdAt: string;
  slot: { id: string; startAt: string; endAt: string };
};

function emptyBookingForm(): BookingForm {
  return { department: "", attendeeCount: "", purpose: "" };
}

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

/** 누락·오류 항목 라벨만 순서대로 모은다. */
function missingBookingLabels(f: BookingForm): string[] {
  const labels: string[] = [];
  if (!f.department.trim()) labels.push("부서");
  const n = parseInt(f.attendeeCount, 10);
  if (!Number.isFinite(n) || n < 1) labels.push("인원");
  if (!f.purpose.trim()) labels.push("목적");
  return labels;
}

function bookingValidationHint(f: BookingForm): string | null {
  const missing = missingBookingLabels(f);
  if (missing.length === 0) return null;
  return `누락된 항목을 입력해 주세요: ${missing.join(", ")}.`;
}

function BookingFields({
  value,
  onChange,
  compact,
  hint,
}: {
  value: BookingForm;
  onChange: (next: BookingForm) => void;
  compact?: boolean;
  hint?: string | null;
}) {
  const baseInput = compact
    ? "mt-0.5 w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-900"
    : "mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-900";
  const labelCls = "block text-xs font-medium text-slate-600";

  return (
    <div className={compact ? "mt-2" : "mt-3"}>
      <div className={compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-3"}>
        <label className={labelCls}>
          부서
          <input
            value={value.department}
            onChange={(e) => onChange({ ...value, department: e.target.value })}
            className={baseInput}
            placeholder="예: 기획본부"
            maxLength={100}
            autoComplete="organization"
          />
        </label>
        <label className={labelCls}>
          인원
          <input
            type="number"
            min={1}
            max={999}
            value={value.attendeeCount}
            onChange={(e) => onChange({ ...value, attendeeCount: e.target.value })}
            className={baseInput}
            placeholder="명"
          />
        </label>
        <label className={labelCls}>
          목적
          <input
            value={value.purpose}
            onChange={(e) => onChange({ ...value, purpose: e.target.value })}
            className={baseInput}
            placeholder="미팅 목적"
            maxLength={500}
          />
        </label>
      </div>
      {hint ? (
        <p className="mt-2 text-xs font-medium leading-snug text-red-600" role="alert">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default function EmployeeHomePage() {
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [formBySlot, setFormBySlot] = useState<Record<string, BookingForm>>({});
  const [bookingFieldHintBySlot, setBookingFieldHintBySlot] = useState<Record<string, string>>({});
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

  function getForm(slotId: string): BookingForm {
    return formBySlot[slotId] ?? emptyBookingForm();
  }

  function setForm(slotId: string, next: BookingForm) {
    setFormBySlot((prev) => ({ ...prev, [slotId]: next }));
    setBookingFieldHintBySlot((prev) => {
      if (!(slotId in prev)) return prev;
      const { [slotId]: _removed, ...rest } = prev;
      return rest;
    });
  }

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
    const f = getForm(slotId);
    const hint = bookingValidationHint(f);
    if (hint) {
      setBookingFieldHintBySlot((prev) => ({ ...prev, [slotId]: hint }));
      return;
    }

    setBookingId(slotId);
    setError(null);
    setBookingFieldHintBySlot((prev) => {
      if (!(slotId in prev)) return prev;
      const { [slotId]: _removed, ...rest } = prev;
      return rest;
    });
    const attendeeCount = parseInt(f.attendeeCount, 10);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId,
          department: f.department.trim(),
          attendeeCount,
          purpose: f.purpose.trim(),
        }),
      });
      let data: { error?: string };
      try {
        data = (await res.json()) as { error?: string };
      } catch {
        setError("서버 응답을 처리하지 못했습니다.");
        return;
      }
      if (!res.ok) {
        setError(data.error || "예약에 실패했습니다.");
        return;
      }
      setForm(slotId, emptyBookingForm());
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
          <BookingFields
            value={getForm(slot.id)}
            onChange={(next) => setForm(slot.id, next)}
            hint={bookingFieldHintBySlot[slot.id] ?? null}
          />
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
                예약 시 <span className="font-medium">부서·인원·목적</span>을 입력한 뒤 예약하기를 누르세요.{" "}
                <span className="font-medium">9시~18시</span> 1시간 단위로 열린 시간만 표시됩니다.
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
                          <BookingFields
                            value={getForm(slot.id)}
                            onChange={(next) => setForm(slot.id, next)}
                            compact
                            hint={bookingFieldHintBySlot[slot.id] ?? null}
                          />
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
                  <p className="mt-1 text-xs text-slate-600">
                    부서 {r.department} · 인원 {r.attendeeCount}명 · 목적 {r.purpose}
                  </p>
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
